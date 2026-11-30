using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.IntegrationTests.Infrastructure;

namespace FinancialTransfer.IntegrationTests.Transactions;

public sealed class WithdrawalTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    [Fact]
    public async Task Withdraw_SufficientFunds_Returns201AndDecreasesBalance()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await FundAsync(account.Id, 100m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await WithdrawAsync(account.Id, 30m);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        (await GetBalanceAsync(account.Id)).ShouldBe(70m);
        var debit = (await GetLedgerEntriesAsync(account.Id)).Single(e => e.Direction == EntryDirection.Debit);
        debit.BalanceAfter.ShouldBe(70m);
    }

    [Fact]
    public async Task Withdraw_InsufficientFunds_Returns422AndRecordsFailedTransaction()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");

        var response = await WithdrawAsync(account.Id, 50m);

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        body.GetProperty("code").GetString().ShouldBe("businessRule");
        var data = body.GetProperty("data");
        data.GetProperty("status").GetString().ShouldBe("Failed");
        data.GetProperty("failureReason").GetString().ShouldBe("InsufficientFunds");

        var transaction = (await GetTransactionsAsync()).ShouldHaveSingleItem();
        transaction.Status.ShouldBe(TransactionStatus.Failed);
        transaction.FailureReason.ShouldBe(TransactionFailureReason.InsufficientFunds);
        transaction.CompletedAt.ShouldBeNull();
        (await GetBalanceAsync(account.Id)).ShouldBe(0m);
        (await GetLedgerEntriesAsync(account.Id)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Withdraw_PassiveAccount_Returns422AccountPassive()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await FundAsync(account.Id, 100m);
        await SetStatusAsync(account.Id, "Passive");
        await SignInAsCustomerAsync("ada@test.local");

        var response = await WithdrawAsync(account.Id, 10m);

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("failureReason").GetString().ShouldBe("AccountPassive");
        (await GetBalanceAsync(account.Id)).ShouldBe(100m);
    }
}
