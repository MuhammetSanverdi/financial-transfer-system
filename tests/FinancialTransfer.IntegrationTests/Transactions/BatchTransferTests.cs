using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Application.Options;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Domain.Services;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.IntegrationTests.Transactions;

public sealed class BatchTransferTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    private const string BatchResource = "transfers/batch";

    [Fact]
    public async Task BatchTransfer_AllValid_CompletesAllItems()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(3);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await BatchAsync(source.Id, [(targets[0].Number, 100m), (targets[1].Number, 50.25m), (targets[2].Number, 10m)]);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var data = await ReadDataAsync(response);
        var batchId = data.GetProperty("batchId").GetGuid();
        data.GetProperty("status").GetString().ShouldBe("Completed");
        data.GetProperty("itemCount").GetInt32().ShouldBe(3);
        data.GetProperty("totalAmount").GetDecimal().ShouldBe(160.25m);
        data.GetProperty("transactions").GetArrayLength().ShouldBe(3);

        var items = (await GetTransactionsAsync()).Where(t => t.Type == TransactionType.Transfer).ToList();
        items.Count.ShouldBe(3);
        items.ShouldAllBe(t => t.BatchId == batchId && t.Status == TransactionStatus.Completed && t.IdempotencyKey == null);
        (await GetBalanceAsync(source.Id)).ShouldBe(339.75m);
        (await GetBalanceAsync(targets[0].Id)).ShouldBe(100m);
        (await GetBalanceAsync(targets[1].Id)).ShouldBe(50.25m);
        (await GetBalanceAsync(targets[2].Id)).ShouldBe(10m);

        // One debit per item on the source; the last BalanceAfter is the final balance.
        var debits = (await GetLedgerEntriesAsync(source.Id)).Where(e => e.Direction == EntryDirection.Debit).ToList();
        debits.Count.ShouldBe(3);
        debits.Min(e => e.BalanceAfter).ShouldBe(339.75m);

        var batch = await WithDbContextAsync(db => db.TransferBatches.AsNoTracking().SingleAsync(CancellationToken));
        batch.Status.ShouldBe(TransactionStatus.Completed);
        batch.TotalAmount.ShouldBe(160.25m);

        var sourceSummary = await WithDbContextAsync(db => db.AccountDailySummaries.AsNoTracking()
            .SingleAsync(s => s.AccountId == source.Id && s.Type == TransactionType.Transfer, CancellationToken));
        sourceSummary.CompletedOutAmount.ShouldBe(160.25m);
        sourceSummary.CompletedCount.ShouldBe(3);
    }

    [Fact]
    public async Task BatchTransfer_OneTargetPassive_NothingMoves()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(3);
        await FundAsync(source.Id, 500m);
        await SetStatusAsync(targets[1].Id, "Passive");
        await SignInAsCustomerAsync("ada@test.local");

        var response = await BatchAsync(source.Id, [(targets[0].Number, 100m), (targets[1].Number, 50m), (targets[2].Number, 10m)]);

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("status").GetString().ShouldBe("Failed");
        data.GetProperty("failureReason").GetString().ShouldBe($"{targets[1].Number}: AccountPassive");
        data.GetProperty("transactions").GetArrayLength().ShouldBe(0);

        (await GetBalanceAsync(source.Id)).ShouldBe(500m);
        foreach (var target in targets)
        {
            (await GetBalanceAsync(target.Id)).ShouldBe(0m);
        }

        (await GetTransactionsAsync()).ShouldNotContain(t => t.Type == TransactionType.Transfer);
        var batch = await WithDbContextAsync(db => db.TransferBatches.AsNoTracking().SingleAsync(CancellationToken));
        batch.Status.ShouldBe(TransactionStatus.Failed);
        batch.FailureReason.ShouldBe($"{targets[1].Number}: AccountPassive");

        // Counted per item in the reports, like a completed batch; no money in or out.
        var summary = await WithDbContextAsync(db => db.AccountDailySummaries.AsNoTracking()
            .SingleAsync(s => s.AccountId == source.Id && s.Type == TransactionType.Transfer, CancellationToken));
        summary.FailedCount.ShouldBe(3);
        summary.FailedAmount.ShouldBe(160m);
        summary.CompletedCount.ShouldBe(0);
        summary.CompletedOutAmount.ShouldBe(0m);
    }

    [Fact]
    public async Task TransferBatches_AsAdmin_ListsCompletedAndFailedNewestFirst_WithItemsForCompleted()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(2);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("ada@test.local");
        (await BatchAsync(source.Id, [(targets[1].Number, 30m), (targets[0].Number, 20m)])).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await BatchAsync(source.Id, [(targets[0].Number, 900m)])).StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        await LoginAsAdminAsync();

        var list = await ReadDataAsync(await Client.GetAsync("/api/transfer-batches", CancellationToken));

        list.GetProperty("totalCount").GetInt32().ShouldBe(2);
        var rows = list.GetProperty("items").EnumerateArray().ToList();
        rows.Select(r => r.GetProperty("status").GetString()).ShouldBe(["Failed", "Completed"]);
        rows[0].GetProperty("failureReason").GetString().ShouldBe("InsufficientFunds");
        rows[1].GetProperty("sourceAccountNumber").GetString().ShouldBe(source.Number);
        rows[1].GetProperty("customerName").GetString().ShouldBe("Test User");
        rows[1].GetProperty("itemCount").GetInt32().ShouldBe(2);
        rows[1].GetProperty("totalAmount").GetDecimal().ShouldBe(50m);

        var failedOnly = await ReadDataAsync(await Client.GetAsync("/api/transfer-batches?status=Failed", CancellationToken));
        failedOnly.GetProperty("items").EnumerateArray().ShouldHaveSingleItem().GetProperty("status").GetString().ShouldBe("Failed");

        var completed = await ReadDataAsync(await Client.GetAsync($"/api/transfer-batches/{rows[1].GetProperty("id").GetGuid()}", CancellationToken));
        completed.GetProperty("items").EnumerateArray()
            .Select(i => (i.GetProperty("targetAccountNumber").GetString(), i.GetProperty("amount").GetDecimal()))
            .ShouldBe([(targets[1].Number, 30m), (targets[0].Number, 20m)]);
        var failed = await ReadDataAsync(await Client.GetAsync($"/api/transfer-batches/{rows[0].GetProperty("id").GetGuid()}", CancellationToken));
        failed.GetProperty("items").GetArrayLength().ShouldBe(0);
    }

    [Fact]
    public async Task TransferBatches_AsCustomer_Returns403()
    {
        await CreateSourceAndTargetsAsync(0);
        await SignInAsCustomerAsync("ada@test.local");

        (await Client.GetAsync("/api/transfer-batches", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task TransferBatches_UnknownIdOrBadStatus_Returns404Or400()
    {
        await LoginAsAdminAsync();

        (await Client.GetAsync($"/api/transfer-batches/{Guid.NewGuid()}", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await Client.GetAsync("/api/transfer-batches?status=Lost", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task BatchTransfer_TotalExceedsBalance_Returns422InsufficientFunds()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(2);
        await FundAsync(source.Id, 100m);
        await SignInAsCustomerAsync("ada@test.local");

        // Each item fits the balance alone; the total does not.
        var response = await BatchAsync(source.Id, [(targets[0].Number, 60m), (targets[1].Number, 60m)]);

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("failureReason").GetString().ShouldBe("InsufficientFunds");
        (await GetBalanceAsync(source.Id)).ShouldBe(100m);
        (await GetTransactionsAsync()).ShouldNotContain(t => t.Type == TransactionType.Transfer);
    }

    [Fact]
    public async Task BatchTransfer_DuplicateTargets_Returns400()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(1);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await BatchAsync(source.Id, [(targets[0].Number, 10m), (targets[0].Number, 20m)]);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await GetBatchCountAsync()).ShouldBe(0);
    }

    [Fact]
    public async Task BatchTransfer_TooManyItems_Returns400()
    {
        var (source, _) = await CreateSourceAndTargetsAsync(0);
        await SignInAsCustomerAsync("ada@test.local");
        var items = Enumerable.Range(0, new TransactionOptions().MaxBatchSize + 1)
            .Select(_ => (AccountNumberGenerator.Generate(), 1m)).ToList();

        var response = await BatchAsync(source.Id, items);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await GetBatchCountAsync()).ShouldBe(0);
    }

    [Fact]
    public async Task BatchTransfer_Replay_ReturnsSameBatch()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(2);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();
        List<(string, decimal)> items = [(targets[0].Number, 100m), (targets[1].Number, 50m)];

        var first = await BatchAsync(source.Id, items, key);
        var second = await BatchAsync(source.Id, items, key);

        first.StatusCode.ShouldBe(HttpStatusCode.Created);
        second.StatusCode.ShouldBe(HttpStatusCode.Created);
        second.Headers.GetValues("Idempotency-Replayed").ShouldHaveSingleItem().ShouldBe("true");
        var firstData = await ReadDataAsync(first);
        var secondData = await ReadDataAsync(second);
        secondData.GetProperty("batchId").GetGuid().ShouldBe(firstData.GetProperty("batchId").GetGuid());
        TransactionIds(secondData).ShouldBe(TransactionIds(firstData));
        (await GetBalanceAsync(source.Id)).ShouldBe(350m);
        (await GetBatchCountAsync()).ShouldBe(1);
    }

    [Fact]
    public async Task BatchTransfer_ReplayOfFailedBatch_ReturnsSame422()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(2);
        await FundAsync(source.Id, 100m);
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();
        List<(string, decimal)> items = [(targets[0].Number, 60m), (targets[1].Number, 60m)];
        var first = await BatchAsync(source.Id, items, key);

        // Enough money now, but the stored outcome is replayed, not re-evaluated.
        await FundAsync(source.Id, 500m);
        await LoginAsCustomerAsync("ada@test.local");
        var second = await BatchAsync(source.Id, items, key);

        first.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        second.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        second.Headers.GetValues("Idempotency-Replayed").ShouldHaveSingleItem().ShouldBe("true");
        var firstBody = await first.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        var secondBody = await second.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        secondBody.GetProperty("title").GetString().ShouldBe(firstBody.GetProperty("title").GetString());
        var firstData = firstBody.GetProperty("data");
        var secondData = secondBody.GetProperty("data");
        secondData.GetProperty("batchId").GetGuid().ShouldBe(firstData.GetProperty("batchId").GetGuid());
        secondData.GetProperty("status").GetString().ShouldBe("Failed");
        secondData.GetProperty("failureReason").GetString().ShouldBe("InsufficientFunds");
        secondData.GetProperty("transactions").GetArrayLength().ShouldBe(0);
        (await GetBalanceAsync(source.Id)).ShouldBe(600m);
        (await GetBatchCountAsync()).ShouldBe(1);
    }

    [Fact]
    public async Task BatchTransfer_SameKeyDifferentItems_Returns409()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(2);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();

        (await BatchAsync(source.Id, [(targets[0].Number, 100m), (targets[1].Number, 50m)], key)).StatusCode.ShouldBe(HttpStatusCode.Created);
        var reordered = await BatchAsync(source.Id, [(targets[1].Number, 50m), (targets[0].Number, 100m)], key);

        reordered.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        (await GetBalanceAsync(source.Id)).ShouldBe(350m);
    }

    [Fact]
    public async Task BatchTransfer_TargetIsSource_Returns400()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(1);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await BatchAsync(source.Id, [(targets[0].Number, 10m), (source.Number, 20m)]);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await GetBatchCountAsync()).ShouldBe(0);
    }

    [Fact]
    public async Task BatchTransfer_UnknownTarget_Returns404()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(1);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("ada@test.local");

        var response = await BatchAsync(source.Id, [(targets[0].Number, 10m), (AccountNumberGenerator.Generate(), 20m)]);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetBalanceAsync(source.Id)).ShouldBe(500m);
        (await GetBatchCountAsync()).ShouldBe(0);
    }

    [Fact]
    public async Task BatchTransfer_FromOtherCustomersAccount_Returns404()
    {
        var (source, targets) = await CreateSourceAndTargetsAsync(1);
        await FundAsync(source.Id, 500m);
        await SignInAsCustomerAsync("t0@test.local");

        var response = await BatchAsync(source.Id, [(targets[0].Number, 10m)]);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await GetBalanceAsync(source.Id)).ShouldBe(500m);
    }

    // Source belongs to ada@test.local; target i belongs to t{i}@test.local.
    private async Task<(TestAccount Source, List<TestAccount> Targets)> CreateSourceAndTargetsAsync(int targetCount)
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var targets = new List<TestAccount>();
        for (var i = 0; i < targetCount; i++)
        {
            targets.Add(await CreateCustomerWithAccountAsync($"t{i}@test.local", $"2000000000{i}"));
        }

        return (source, targets);
    }

    private Task<HttpResponseMessage> BatchAsync(Guid sourceAccountId, IEnumerable<(string Number, decimal Amount)> items, string? idempotencyKey = null) =>
        PostMoneyAsync(BatchResource, new
        {
            sourceAccountId,
            items = items.Select(i => new { targetAccountNumber = i.Number, amount = i.Amount }),
            description = "payroll"
        }, idempotencyKey ?? NewKey());

    private Task<int> GetBatchCountAsync() => WithDbContextAsync(db => db.TransferBatches.CountAsync(CancellationToken));

    private static List<Guid> TransactionIds(JsonElement data) =>
        data.GetProperty("transactions").EnumerateArray().Select(t => t.GetProperty("transactionId").GetGuid()).ToList();
}
