using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Domain.Services;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.IntegrationTests.Transactions;

public sealed class TransferTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    [Fact]
    public async Task Transfer_HappyPath_MovesMoneyAndCreatesTwoLedgerEntries()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await TransferAsync(source.Id, target.Number, 100m);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var transactionId = (await ReadDataAsync(response)).GetProperty("transactionId").GetGuid();
        (await GetBalanceAsync(source.Id)).ShouldBe(150m);
        (await GetBalanceAsync(target.Id)).ShouldBe(100m);

        var debit = (await GetLedgerEntriesAsync(source.Id)).Single(e => e.TransactionId == transactionId);
        var credit = (await GetLedgerEntriesAsync(target.Id)).ShouldHaveSingleItem();
        debit.Direction.ShouldBe(EntryDirection.Debit);
        debit.BalanceAfter.ShouldBe(150m);
        credit.Direction.ShouldBe(EntryDirection.Credit);
        credit.TransactionId.ShouldBe(transactionId);
        credit.BalanceAfter.ShouldBe(100m);
    }

    [Fact]
    public async Task Transfer_CurrencyMismatch_Returns422AndFailedRecord()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321", "USD");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await TransferAsync(source.Id, target.Number, 100m);

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("failureReason").GetString().ShouldBe("CurrencyMismatch");
        var failed = (await GetTransactionsAsync()).Single(t => t.Type == TransactionType.Transfer);
        failed.Status.ShouldBe(TransactionStatus.Failed);
        failed.FailureReason.ShouldBe(TransactionFailureReason.CurrencyMismatch);
        (await GetBalanceAsync(source.Id)).ShouldBe(250m);
        (await GetBalanceAsync(target.Id)).ShouldBe(0m);
    }

    [Fact]
    public async Task Transfer_ToSameAccount_Returns400AndNoRecord()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await TransferAsync(source.Id, source.Number, 100m);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await GetTransactionsAsync()).ShouldNotContain(t => t.Type == TransactionType.Transfer);
        (await GetBalanceAsync(source.Id)).ShouldBe(250m);
    }

    [Fact]
    public async Task Transfer_ToPassiveAccount_Returns422()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 250m);
        await SetStatusAsync(target.Id, "Passive");
        await SignInAsCustomerAsync("ada@test.local");

        var response = await TransferAsync(source.Id, target.Number, 100m);

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("failureReason").GetString().ShouldBe("AccountPassive");
        (await GetBalanceAsync(source.Id)).ShouldBe(250m);
    }

    [Fact]
    public async Task Transfer_UnknownRecipient_Returns404()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await TransferAsync(source.Id, AccountNumberGenerator.Generate(), 100m);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetTransactionsAsync()).ShouldNotContain(t => t.Type == TransactionType.Transfer);
    }

    [Fact]
    public async Task Transfer_AsAdmin_Returns403()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 250m);

        var response = await TransferAsync(source.Id, target.Number, 100m);

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Transfer_FromOtherCustomersAccount_Returns404()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("bob@test.local");

        var response = await TransferAsync(source.Id, target.Number, 100m);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetBalanceAsync(source.Id)).ShouldBe(250m);
    }

    [Fact]
    public async Task DailySummary_AfterTransfer_HasOutOnSourceInOnTargetCountOnSourceOnly()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("ada@test.local");

        (await TransferAsync(source.Id, target.Number, 100m)).StatusCode.ShouldBe(HttpStatusCode.Created);

        var summaries = await WithDbContextAsync(db => db.AccountDailySummaries.AsNoTracking()
            .Where(s => s.Type == TransactionType.Transfer).ToListAsync(CancellationToken));
        var sourceRow = summaries.Single(s => s.AccountId == source.Id);
        var targetRow = summaries.Single(s => s.AccountId == target.Id);
        sourceRow.CompletedOutAmount.ShouldBe(100m);
        sourceRow.CompletedInAmount.ShouldBe(0m);
        sourceRow.CompletedCount.ShouldBe(1);
        sourceRow.Currency.ShouldBe(Currency.TRY);
        targetRow.CompletedInAmount.ShouldBe(100m);
        targetRow.CompletedOutAmount.ShouldBe(0m);
        targetRow.CompletedCount.ShouldBe(0);
    }

    [Fact]
    public async Task DailySummary_FailedTransfer_CountsFailureOnSourceOnly()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await SignInAsCustomerAsync("ada@test.local");

        (await TransferAsync(source.Id, target.Number, 100m)).StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        (await TransferAsync(source.Id, target.Number, 20m)).StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);

        var summary = (await WithDbContextAsync(db => db.AccountDailySummaries.AsNoTracking().ToListAsync(CancellationToken))).ShouldHaveSingleItem();
        summary.AccountId.ShouldBe(source.Id);
        summary.FailedCount.ShouldBe(2);
        summary.FailedAmount.ShouldBe(120m);
        summary.CompletedCount.ShouldBe(0);
    }
}
