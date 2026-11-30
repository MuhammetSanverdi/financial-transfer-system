using System.Net;
using FinancialTransfer.Application.Services.MoneyMovement;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.IntegrationTests.Infrastructure;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Transactions;

public sealed class IdempotencyTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    private const string ReplayedHeader = "Idempotency-Replayed";

    [Fact]
    public async Task Idempotency_SameKeySamePayload_ReplaysWithoutSecondEffect()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();

        var first = await DepositAsync(account.Id, 75m, key);
        var second = await DepositAsync(account.Id, 75m, key);

        first.StatusCode.ShouldBe(HttpStatusCode.Created);
        first.Headers.Contains(ReplayedHeader).ShouldBeFalse();
        second.StatusCode.ShouldBe(HttpStatusCode.Created);
        second.Headers.GetValues(ReplayedHeader).ShouldBe(["true"]);
        (await ReadDataAsync(second)).GetProperty("transactionNumber").GetString()
            .ShouldBe((await ReadDataAsync(first)).GetProperty("transactionNumber").GetString());
        (await GetBalanceAsync(account.Id)).ShouldBe(75m);
        (await GetTransactionsAsync()).ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Idempotency_SameUuidDifferentCase_ReplaysAsOneKey()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();

        var first = await DepositAsync(account.Id, 75m, key.ToUpperInvariant());
        var second = await DepositAsync(account.Id, 75m, key.ToLowerInvariant());

        first.StatusCode.ShouldBe(HttpStatusCode.Created);
        second.StatusCode.ShouldBe(HttpStatusCode.Created);
        second.Headers.GetValues(ReplayedHeader).ShouldBe(["true"]);
        (await GetBalanceAsync(account.Id)).ShouldBe(75m);
        (await GetTransactionsAsync()).ShouldHaveSingleItem().IdempotencyKey.ShouldBe(key.ToLowerInvariant());
    }

    [Fact]
    public async Task Idempotency_ReplayOfFailed_Returns422Again()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();

        var first = await WithdrawAsync(account.Id, 10m, key);
        // Funding in between must not turn the replay into a success.
        await FundAsync(account.Id, 100m);
        await LoginAsCustomerAsync("ada@test.local");
        var second = await WithdrawAsync(account.Id, 10m, key);

        first.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        second.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        second.Headers.GetValues(ReplayedHeader).ShouldBe(["true"]);
        (await GetBalanceAsync(account.Id)).ShouldBe(100m);
    }

    [Fact]
    public async Task Idempotency_SameKeyDifferentAmount_Returns409()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();

        (await DepositAsync(account.Id, 75m, key)).StatusCode.ShouldBe(HttpStatusCode.Created);
        var second = await DepositAsync(account.Id, 80m, key);

        second.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await GetBalanceAsync(account.Id)).ShouldBe(75m);
    }

    [Fact]
    public async Task Idempotency_SameKeyDifferentUsers_CreatesTwoTransactions()
    {
        var adaAccount = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var bobAccount = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        var key = NewKey();

        await SignInAsCustomerAsync("ada@test.local");
        (await DepositAsync(adaAccount.Id, 10m, key)).StatusCode.ShouldBe(HttpStatusCode.Created);
        await SignInAsCustomerAsync("bob@test.local");
        var bobResponse = await DepositAsync(bobAccount.Id, 10m, key);

        bobResponse.StatusCode.ShouldBe(HttpStatusCode.Created);
        bobResponse.Headers.Contains(ReplayedHeader).ShouldBeFalse();
        (await GetTransactionsAsync()).Count.ShouldBe(2);
        (await GetBalanceAsync(bobAccount.Id)).ShouldBe(10m);
    }

    [Fact]
    public async Task Idempotency_RaceOnUniqueIndex_ReplaysCommittedOutcome()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var userId = (await SignInAsCustomerAsync("ada@test.local")).GetProperty("user").GetProperty("userId").GetGuid();
        var key = NewKey();

        // A concurrent request holds the same (user, key) uncommitted, so this request passes the lookup
        // and then blocks on the unique index until the other one commits.
        await using var scope = Factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<FinancialTransferDbContext>();
        await using var other = await db.Database.BeginTransactionAsync(CancellationToken);
        var winner = FinancialTransaction.Start("FT20260101RACE000001", TransactionType.Deposit, 5m, Currency.TRY, null, account.Id, null,
            userId, key, RequestHasher.Hash(TransactionType.Deposit, null, account.Id, 5m, null), null, DateTime.UtcNow);
        winner.Complete(DateTime.UtcNow);
        db.FinancialTransactions.Add(winner);
        await db.SaveChangesAsync(CancellationToken);

        var pending = DepositAsync(account.Id, 5m, key);
        await WaitForBlockedBackendAsync();
        await other.CommitAsync(CancellationToken);
        var response = await pending;

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        response.Headers.GetValues(ReplayedHeader).ShouldBe(["true"]);
        (await ReadDataAsync(response)).GetProperty("transactionNumber").GetString().ShouldBe(winner.TransactionNumber);
        (await GetTransactionsAsync()).ShouldHaveSingleItem();
        (await GetBalanceAsync(account.Id)).ShouldBe(0m);
    }

    private async Task WaitForBlockedBackendAsync()
    {
        for (var i = 0; i < 100; i++)
        {
            var waiting = await WithDbContextAsync(db => db.Database
                .SqlQueryRaw<int>("SELECT count(*)::int AS \"Value\" FROM pg_stat_activity WHERE wait_event_type = 'Lock'")
                .SingleAsync(CancellationToken));
            if (waiting > 0)
            {
                return;
            }

            await Task.Delay(50, CancellationToken);
        }

        throw new TimeoutException("The request never blocked on the idempotency index.");
    }
}
