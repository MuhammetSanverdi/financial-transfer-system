using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Services;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Accounts;

public sealed class AccountTests(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    private const string InitialPassword = "Initial123!";
    private const string Password = "Changed123!";

    private async Task<Guid> CreateCustomerAsync(string email, string identityNumber, string firstName = "Ada", string lastName = "Lovelace")
    {
        await LoginAsAdminAsync();
        var response = await Client.PostAsJsonAsync("/api/customers",
            new { firstName, lastName, identityNumber, email, phoneNumber = "+905551234567", initialPassword = InitialPassword }, CancellationToken);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data").GetProperty("id").GetGuid();
    }

    // Completes the forced password change and signs in with the final password.
    private async Task SignInAsCustomerAsync(string email)
    {
        await LoginAsAsync(email, InitialPassword);
        (await Client.PostAsJsonAsync("/api/auth/change-password",
            new { currentPassword = InitialPassword, newPassword = Password }, CancellationToken)).EnsureSuccessStatusCode();
        await LoginAsAsync(email, Password);
    }

    private async Task<JsonElement> OpenAccountAsync(string name = "Main", string currency = "TRY")
    {
        var response = await Client.PostAsJsonAsync("/api/accounts", new { name, currency }, CancellationToken);
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
    }

    [Fact]
    public async Task CreateAccount_AsCustomer_OpensActiveZeroBalanceAccount()
    {
        var customerId = await CreateCustomerAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");

        var account = await OpenAccountAsync("Savings", "USD");

        account.GetProperty("customerId").GetGuid().ShouldBe(customerId);
        account.GetProperty("status").GetString().ShouldBe("Active");
        account.GetProperty("balance").GetDecimal().ShouldBe(0m);
        account.GetProperty("currency").GetString().ShouldBe("USD");
        AccountNumberGenerator.IsValid(account.GetProperty("accountNumber").GetString()).ShouldBeTrue();
    }

    [Fact]
    public async Task CreateAccount_AsAdminForCustomer_Returns201()
    {
        var customerId = await CreateCustomerAsync("ada@test.local", "12345678901");

        var response = await Client.PostAsJsonAsync($"/api/customers/{customerId}/accounts", new { name = "Main", currency = "EUR" }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("customerId").GetGuid().ShouldBe(customerId);
        var list = await Client.GetFromJsonAsync<JsonElement>($"/api/customers/{customerId}/accounts", CancellationToken);
        list.GetProperty("data").GetArrayLength().ShouldBe(1);
    }

    [Fact]
    public async Task CustomerCanHaveMultipleAccounts_MyAccountsReturnsAll()
    {
        await CreateCustomerAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        await OpenAccountAsync("One");
        await OpenAccountAsync("Two", "EUR");

        var mine = await Client.GetFromJsonAsync<JsonElement>("/api/accounts/me", CancellationToken);

        mine.GetProperty("data").EnumerateArray().Select(a => a.GetProperty("name").GetString())
            .ShouldBe(["One", "Two"]);
    }

    [Fact]
    public async Task GetAccount_OtherCustomersAccount_Returns404()
    {
        await CreateCustomerAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var accountId = (await OpenAccountAsync()).GetProperty("id").GetGuid();
        await CreateCustomerAsync("bob@test.local", "10987654321", "Bob", "Builder");
        await SignInAsCustomerAsync("bob@test.local");

        var response = await Client.GetAsync($"/api/accounts/{accountId}", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task ChangeStatus_AdminSetsPassive_StatusPassive()
    {
        await CreateCustomerAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var accountId = (await OpenAccountAsync()).GetProperty("id").GetGuid();
        await LoginAsAdminAsync();

        var response = await Client.PatchAsJsonAsync($"/api/accounts/{accountId}/status", new { status = "Passive" }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("status").GetString().ShouldBe("Passive");
    }

    [Fact]
    public async Task ChangeStatus_AsCustomer_Returns403()
    {
        await CreateCustomerAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var accountId = (await OpenAccountAsync()).GetProperty("id").GetGuid();

        var response = await Client.PatchAsJsonAsync($"/api/accounts/{accountId}/status", new { status = "Passive" }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Lookup_ExistingAccount_ReturnsMaskedName()
    {
        await CreateCustomerAsync("ahmet@test.local", "12345678901", "Ahmet", "Yılmaz");
        await SignInAsCustomerAsync("ahmet@test.local");
        var number = (await OpenAccountAsync()).GetProperty("accountNumber").GetString();

        var response = await Client.GetAsync($"/api/accounts/lookup?accountNumber={number}", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("maskedHolderName").GetString().ShouldBe("Ah*** Yı***");
        data.GetProperty("isActive").GetBoolean().ShouldBeTrue();
        data.TryGetProperty("balance", out _).ShouldBeFalse();
        data.TryGetProperty("customerId", out _).ShouldBeFalse();
    }

    [Fact]
    public async Task Lookup_InvalidChecksum_Returns400()
    {
        await CreateCustomerAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var valid = AccountNumberGenerator.Generate();
        var invalid = valid[..^1] + (char)('0' + (valid[^1] - '0' + 1) % 10);

        var response = await Client.GetAsync($"/api/accounts/lookup?accountNumber={invalid}", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task NewCustomer_BeforePasswordChange_Gets403PasswordChangeRequired()
    {
        await CreateCustomerAsync("ada@test.local", "12345678901");
        await LoginAsAsync("ada@test.local", InitialPassword);

        var response = await Client.GetAsync("/api/accounts/me", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        body.GetProperty("code").GetString().ShouldBe("passwordChangeRequired");
    }

    [Fact]
    public async Task NewCustomer_AfterPasswordChange_CanAccessMyAccounts()
    {
        await CreateCustomerAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");

        var response = await Client.GetAsync("/api/accounts/me", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task LockForUpdate_InsideTransaction_ReturnsRowsOrderedById()
    {
        var customerId = await CreateCustomerAsync("ada@test.local", "12345678901");
        var ids = new List<Guid>();
        for (var i = 0; i < 3; i++)
        {
            var response = await Client.PostAsJsonAsync($"/api/customers/{customerId}/accounts", new { name = $"A{i}", currency = "TRY" }, CancellationToken);
            ids.Add((await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data").GetProperty("id").GetGuid());
        }

        await using var scope = Factory.Services.CreateAsyncScope();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var accounts = scope.ServiceProvider.GetRequiredService<IAccountRepository>();
        await using var transaction = await unitOfWork.BeginTransactionAsync(CancellationToken);

        var locked = await accounts.LockForUpdateAsync(ids, CancellationToken);
        locked.Select(a => a.Id).ShouldBe(ids.Order());

        locked[0].Credit(25m, DateTime.UtcNow);
        await unitOfWork.SaveAsync(CancellationToken);
        await transaction.CommitAsync(CancellationToken);

        var creditedId = locked[0].Id;
        var balance = await WithDbContextAsync(db => db.Accounts.AsNoTracking().Where(a => a.Id == creditedId).Select(a => a.Balance).SingleAsync(CancellationToken));
        balance.ShouldBe(25m);
    }
}
