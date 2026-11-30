using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.IntegrationTests.Infrastructure;

namespace FinancialTransfer.IntegrationTests.Transactions;

public sealed class DepositTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    [Fact]
    public async Task Deposit_OwnAccount_Returns201AndIncreasesBalance()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");

        var response = await DepositAsync(account.Id, 150.25m);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var data = await ReadDataAsync(response);
        data.GetProperty("status").GetString().ShouldBe("Completed");
        data.GetProperty("type").GetString().ShouldBe("Deposit");
        data.TryGetProperty("isReplay", out _).ShouldBeFalse();
        response.Headers.Location!.OriginalString.ShouldBe($"/api/transactions/{data.GetProperty("transactionNumber").GetString()}");
        (await GetBalanceAsync(account.Id)).ShouldBe(150.25m);

        var entry = (await GetLedgerEntriesAsync(account.Id)).ShouldHaveSingleItem();
        entry.Direction.ShouldBe(EntryDirection.Credit);
        entry.Amount.ShouldBe(150.25m);
        entry.BalanceAfter.ShouldBe(150.25m);
        entry.TransactionId.ShouldBe(data.GetProperty("transactionId").GetGuid());
    }

    [Fact]
    public async Task Deposit_AdminToAnyAccount_Returns201()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");

        var response = await DepositAsync(account.Id, 40m);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        (await GetBalanceAsync(account.Id)).ShouldBe(40m);
    }

    [Fact]
    public async Task Deposit_ToOtherCustomersAccount_Returns404()
    {
        var adaAccount = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await SignInAsCustomerAsync("bob@test.local");

        var response = await DepositAsync(adaAccount.Id, 10m);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetTransactionsAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Deposit_AdminToUnknownAccount_Returns404()
    {
        await LoginAsAdminAsync();

        var response = await DepositAsync(Guid.CreateVersion7(), 10m);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetTransactionsAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Money_MissingIdempotencyKey_Returns400()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");

        var response = await PostMoneyAsync("deposits", new { accountId = account.Id, amount = 10m }, idempotencyKey: null);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        body.GetProperty("errors").TryGetProperty("idempotencyKey", out _).ShouldBeTrue();
        (await GetTransactionsAsync()).ShouldBeEmpty();
    }

    [Fact]
    public async Task Deposit_ThreeFractionDigits_Returns400()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");

        var response = await DepositAsync(account.Id, 1.001m);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        body.GetProperty("errors").TryGetProperty("amount", out _).ShouldBeTrue();
    }
}
