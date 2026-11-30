using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.IntegrationTests.Customers;

public sealed class CustomerTests(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    private const string Password = "Initial123!";

    private static object NewCustomer(string email = "ada@test.local", string identityNumber = "12345678901", string lastName = "Lovelace") => new
    {
        firstName = "Ada",
        lastName,
        identityNumber,
        email,
        phoneNumber = "+905551234567",
        initialPassword = Password
    };

    [Fact]
    public async Task CreateCustomer_AsAdmin_Returns201AndCustomerCanLogin()
    {
        await LoginAsAdminAsync();

        var response = await Client.PostAsJsonAsync("/api/customers", NewCustomer(), CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        var id = data.GetProperty("id").GetGuid();
        response.Headers.Location!.ToString().ShouldEndWith($"/api/customers/{id}");
        data.GetProperty("accounts").GetArrayLength().ShouldBe(0);

        var login = await LoginAsAsync("ada@test.local", Password);
        login.GetProperty("mustChangePassword").GetBoolean().ShouldBeTrue();
        login.GetProperty("user").GetProperty("customerId").GetGuid().ShouldBe(id);
    }

    [Fact]
    public async Task CreateCustomer_AsCustomer_Returns403()
    {
        await LoginAsAdminAsync();
        (await Client.PostAsJsonAsync("/api/customers", NewCustomer(), CancellationToken)).EnsureSuccessStatusCode();
        await LoginAsAsync("ada@test.local", Password);
        (await Client.PostAsJsonAsync("/api/auth/change-password",
            new { currentPassword = Password, newPassword = "Changed123!" }, CancellationToken)).EnsureSuccessStatusCode();
        await LoginAsAsync("ada@test.local", "Changed123!");

        var create = await Client.PostAsJsonAsync("/api/customers", NewCustomer("other@test.local", "10987654321"), CancellationToken);
        var list = await Client.GetAsync("/api/customers", CancellationToken);

        create.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        list.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Login_WithStalePasswordChangeToken_Succeeds()
    {
        await LoginAsAdminAsync();
        (await Client.PostAsJsonAsync("/api/customers", NewCustomer(), CancellationToken)).EnsureSuccessStatusCode();
        await LoginAsAsync("ada@test.local", Password);

        var response = await Client.PostAsJsonAsync("/api/auth/login", new { email = "ada@test.local", password = Password }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task CreateCustomer_DuplicateEmail_Returns409()
    {
        await LoginAsAdminAsync();
        (await Client.PostAsJsonAsync("/api/customers", NewCustomer(), CancellationToken)).EnsureSuccessStatusCode();

        var response = await Client.PostAsJsonAsync("/api/customers", NewCustomer(identityNumber: "10987654321"), CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await response.Content.ReadAsStringAsync(CancellationToken)).ShouldContain(ResponseMessages.CustomerAlreadyExists);
    }

    [Fact]
    public async Task CreateCustomer_InvalidIdentityNumber_Returns400WithFieldError()
    {
        await LoginAsAdminAsync();

        var response = await Client.PostAsJsonAsync("/api/customers", NewCustomer(identityNumber: "123"), CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var errors = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("errors");
        errors.EnumerateObject().ShouldContain(p => p.Name.Equals("identityNumber", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task CreateCustomer_EmailOfExistingAdminUser_Returns409AndNoCustomerRow()
    {
        await LoginAsAdminAsync();

        var response = await Client.PostAsJsonAsync("/api/customers",
            NewCustomer(email: FinancialTransferApiFactory.AdminEmail), CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await WithDbContextAsync(db => db.Customers.CountAsync(CancellationToken))).ShouldBe(0);
    }

    [Fact]
    public async Task UpdateCustomer_ChangesFieldsAndSetsUpdatedAt()
    {
        await LoginAsAdminAsync();
        var created = await Client.PostAsJsonAsync("/api/customers", NewCustomer(), CancellationToken);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data").GetProperty("id").GetGuid();

        var response = await Client.PutAsJsonAsync($"/api/customers/{id}", new
        {
            firstName = "Augusta",
            lastName = "King",
            email = "augusta@test.local",
            phoneNumber = "+905559876543"
        }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("firstName").GetString().ShouldBe("Augusta");
        data.GetProperty("email").GetString().ShouldBe("augusta@test.local");
        var customer = await WithDbContextAsync(db => db.Customers.AsNoTracking().SingleAsync(c => c.Id == id, CancellationToken));
        customer.UpdatedAt.ShouldNotBeNull();
        customer.IdentityNumber.ShouldBe("12345678901");
    }

    [Fact]
    public async Task GetCustomerById_UnknownId_Returns404()
    {
        await LoginAsAdminAsync();

        var response = await Client.GetAsync($"/api/customers/{Guid.NewGuid()}", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task GetCustomers_SearchByLastNamePrefix_ReturnsMatchesPaged()
    {
        await LoginAsAdminAsync();
        for (var i = 0; i < 25; i++)
        {
            var created = await Client.PostAsJsonAsync("/api/customers",
                NewCustomer($"smith{i}@test.local", $"1000000{i:D4}", "Smith"), CancellationToken);
            created.EnsureSuccessStatusCode();
        }

        (await Client.PostAsJsonAsync("/api/customers", NewCustomer("jones@test.local", "20000000000", "Jones"), CancellationToken))
            .EnsureSuccessStatusCode();

        var page = await Client.GetFromJsonAsync<JsonElement>("/api/customers?search=smi&page=1&pageSize=10", CancellationToken);
        var data = page.GetProperty("data");
        data.GetProperty("totalCount").GetInt32().ShouldBe(25);
        data.GetProperty("items").GetArrayLength().ShouldBe(10);

        // '%' is literal, not a wildcard.
        var wildcard = await Client.GetFromJsonAsync<JsonElement>("/api/customers?search=%25", CancellationToken);
        wildcard.GetProperty("data").GetProperty("totalCount").GetInt32().ShouldBe(0);
    }

    [Fact]
    public async Task UpdateCustomer_ChangedEmail_LoginUsesNewEmailOnly()
    {
        await LoginAsAdminAsync();
        var created = await Client.PostAsJsonAsync("/api/customers", NewCustomer(), CancellationToken);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data").GetProperty("id").GetGuid();

        var update = await Client.PutAsJsonAsync($"/api/customers/{id}", new
        {
            firstName = "Ada",
            lastName = "Lovelace",
            email = "new@test.local",
            phoneNumber = "+905551234567"
        }, CancellationToken);
        update.EnsureSuccessStatusCode();

        var oldLogin = await Client.PostAsJsonAsync("/api/auth/login", new { email = "ada@test.local", password = Password }, CancellationToken);
        oldLogin.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        var newLogin = await Client.PostAsJsonAsync("/api/auth/login", new { email = "new@test.local", password = Password }, CancellationToken);
        newLogin.StatusCode.ShouldBe(HttpStatusCode.OK);
    }
}
