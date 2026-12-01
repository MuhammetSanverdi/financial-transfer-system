using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Domain.Services;
using FinancialTransfer.IntegrationTests.Infrastructure;

namespace FinancialTransfer.IntegrationTests.Transactions;

public sealed class HistoryTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    private static readonly DateTime BaseTime = new(2026, 11, 20, 9, 0, 0, DateTimeKind.Utc);

    [Fact]
    public async Task History_IncludesFailedAttemptsWithDirection()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 1000m);
        await SignInAsCustomerAsync("ada@test.local");
        (await TransferAsync(source.Id, target.Number, 100m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await TransferAsync(source.Id, target.Number, 5000m)).StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);

        var page = await GetPageAsync($"/api/accounts/{source.Id}/transactions");

        var items = page.GetProperty("items").EnumerateArray().ToList();
        items.Count.ShouldBe(3);
        var failed = items.Single(i => i.GetProperty("status").GetString() == "Failed");
        failed.GetProperty("direction").GetString().ShouldBe("Debit");
        failed.GetProperty("failureReason").GetString().ShouldBe("InsufficientFunds");
        failed.GetProperty("counterpartyAccountNumber").GetString().ShouldBe(target.Number);
        failed.GetProperty("balanceAfter").ValueKind.ShouldBe(JsonValueKind.Null);
        var sent = items.Single(i => i.GetProperty("type").GetString() == "Transfer" && i.GetProperty("status").GetString() == "Completed");
        sent.GetProperty("direction").GetString().ShouldBe("Debit");
        sent.GetProperty("balanceAfter").GetDecimal().ShouldBe(900m);
        var deposit = items.Single(i => i.GetProperty("type").GetString() == "Deposit");
        deposit.GetProperty("direction").GetString().ShouldBe("Credit");
        deposit.GetProperty("balanceAfter").GetDecimal().ShouldBe(1000m);
        page.GetProperty("hasMore").GetBoolean().ShouldBeFalse();
        page.GetProperty("nextCursor").ValueKind.ShouldBe(JsonValueKind.Null);

        // The receiver sees only the completed credit; the failed attempt never reached it.
        await SignInAsCustomerAsync("bob@test.local");
        var received = (await GetPageAsync($"/api/accounts/{target.Id}/transactions")).GetProperty("items").EnumerateArray().ShouldHaveSingleItem();
        received.GetProperty("status").GetString().ShouldBe("Completed");
        received.GetProperty("direction").GetString().ShouldBe("Credit");
        received.GetProperty("counterpartyAccountNumber").GetString().ShouldBe(source.Number);
    }

    [Fact]
    public async Task FailedIncomingTransfer_HiddenFromRecipient_VisibleToSender()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await SignInAsCustomerAsync("ada@test.local");
        var failed = await TransferAsync(source.Id, target.Number, 5000m);
        failed.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var number = (await ReadDataAsync(failed)).GetProperty("transactionNumber").GetString();

        var sent = (await GetPageAsync($"/api/accounts/{source.Id}/transactions")).GetProperty("items").EnumerateArray().ShouldHaveSingleItem();
        sent.GetProperty("direction").GetString().ShouldBe("Debit");
        sent.GetProperty("failureReason").GetString().ShouldBe("InsufficientFunds");
        (await Client.GetAsync($"/api/transactions/{number}", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.OK);

        await SignInAsCustomerAsync("bob@test.local");
        (await GetPageAsync($"/api/accounts/{target.Id}/transactions")).GetProperty("items").GetArrayLength().ShouldBe(0);
        var export = await Client.GetStringAsync($"/api/accounts/{target.Id}/transactions/export", CancellationToken);
        export.Split('\n', StringSplitOptions.RemoveEmptyEntries).Length.ShouldBe(1);
        (await Client.GetAsync($"/api/transactions/{number}", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        await LoginAsAdminAsync();
        (await Client.GetAsync($"/api/transactions/{number}", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task History_FilterByTypeAndAmountRange_ReturnsOnlyMatches()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        foreach (var amount in new[] { 50m, 150m, 300m, 400m })
        {
            (await DepositAsync(account.Id, amount)).StatusCode.ShouldBe(HttpStatusCode.Created);
        }

        (await WithdrawAsync(account.Id, 200m)).StatusCode.ShouldBe(HttpStatusCode.Created);

        var page = await GetPageAsync($"/api/accounts/{account.Id}/transactions?type=Deposit&minAmount=100&maxAmount=300");

        var amounts = page.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("amount").GetDecimal()).Order().ToList();
        amounts.ShouldBe([150m, 300m]);
    }

    [Fact]
    public async Task History_FilterByDateRange_UsesIstanbulBusinessDay()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        // 21:30Z is 00:30 on Nov 30 in Istanbul (UTC+3); 20:30Z is still Nov 29 there.
        var nov30 = Deposit(account.Id, 10m, new DateTime(2026, 11, 29, 21, 30, 0, DateTimeKind.Utc));
        var nov29 = Deposit(account.Id, 20m, new DateTime(2026, 11, 29, 20, 30, 0, DateTimeKind.Utc));
        await InsertAsync(nov30, nov29);

        var onNov30 = await GetPageAsync($"/api/accounts/{account.Id}/transactions?from=2026-11-30&to=2026-11-30");
        var onNov29 = await GetPageAsync($"/api/accounts/{account.Id}/transactions?from=2026-11-29&to=2026-11-29");

        Ids(onNov30).ShouldBe([nov30.Id]);
        Ids(onNov29).ShouldBe([nov29.Id]);
    }

    [Fact]
    public async Task History_KeysetPaging_ByCreatedAtDesc_NoGapsNoDuplicates()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        // Groups of three share a timestamp, so pages must split on the id tie-break; withdrawals use the debit branch.
        var transactions = Enumerable.Range(0, 45)
            .Select(i => i % 2 == 0
                ? Deposit(account.Id, 10m + i, BaseTime.AddSeconds(i / 3))
                : Withdrawal(account.Id, 10m + i, BaseTime.AddSeconds(i / 3)))
            .ToArray();
        await InsertAsync(transactions);

        var pages = await GetAllPagesAsync($"/api/accounts/{account.Id}/transactions?pageSize=20");

        pages.Select(p => p.Count).ShouldBe([20, 20, 5]);
        var items = pages.SelectMany(p => p).ToList();
        items.Select(i => i.Id).ShouldBe(transactions.Select(t => t.Id), ignoreOrder: true);
        items.Select(i => i.Id).Distinct().Count().ShouldBe(45);
        items.ShouldBe(items.OrderByDescending(i => i.CreatedAt).ThenByDescending(i => i.Id.ToString(), StringComparer.Ordinal).ToList());
    }

    [Fact]
    public async Task History_KeysetPaging_ByAmountAsc_IsOrdered()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var transactions = Enumerable.Range(0, 30)
            .Select(i => Deposit(account.Id, 10m * (i % 4 + 1), BaseTime.AddMinutes(i)))
            .ToArray();
        await InsertAsync(transactions);

        var pages = await GetAllPagesAsync($"/api/accounts/{account.Id}/transactions?sortBy=Amount&sortDirection=Asc&pageSize=7");

        var items = pages.SelectMany(p => p).ToList();
        items.Select(i => i.Id).ShouldBe(transactions.Select(t => t.Id), ignoreOrder: true);
        items.Select(i => i.Id).Distinct().Count().ShouldBe(30);
        // Equal amounts are ordered by id, which PostgreSQL compares like the lowercase hex string.
        items.ShouldBe(items.OrderBy(i => i.Amount).ThenBy(i => i.Id.ToString(), StringComparer.Ordinal).ToList());
    }

    [Fact]
    public async Task History_CursorWithDifferentSort_Returns400()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await InsertAsync(Deposit(account.Id, 10m, BaseTime), Deposit(account.Id, 20m, BaseTime.AddMinutes(1)));
        var first = await GetPageAsync($"/api/accounts/{account.Id}/transactions?pageSize=1");
        var cursor = first.GetProperty("nextCursor").GetString();
        cursor.ShouldNotBeNull();

        var response = await Client.GetAsync($"/api/accounts/{account.Id}/transactions?pageSize=1&sortBy=Amount&cursor={cursor}", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task History_GarbageCursor_Returns400()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");

        var response = await Client.GetAsync($"/api/accounts/{account.Id}/transactions?cursor=not-a-cursor", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task History_InvalidRanges_Returns400()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");

        (await Client.GetAsync($"/api/accounts/{account.Id}/transactions?from=2026-11-30&to=2026-11-29", CancellationToken))
            .StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await Client.GetAsync($"/api/accounts/{account.Id}/transactions?minAmount=50&maxAmount=10", CancellationToken))
            .StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await Client.GetAsync($"/api/accounts/{account.Id}/transactions?pageSize=101", CancellationToken))
            .StatusCode.ShouldBe(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task History_OtherCustomersAccount_Returns404()
    {
        await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var other = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await SignInAsCustomerAsync("ada@test.local");

        (await Client.GetAsync($"/api/accounts/{other.Id}/transactions", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await Client.GetAsync($"/api/accounts/{other.Id}/transactions/export", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task TransactionDetail_Sender_SeesOnlyOwnDebitEntry()
    {
        var (source, target, number) = await TransferForDetailAsync();

        var detail = await GetDetailAsync(number);

        detail.GetProperty("sourceAccountNumber").GetString().ShouldBe(source.Number);
        detail.GetProperty("targetAccountNumber").GetString().ShouldBe(target.Number);
        var entry = detail.GetProperty("ledgerEntries").EnumerateArray().ShouldHaveSingleItem();
        entry.GetProperty("direction").GetString().ShouldBe("Debit");
        entry.GetProperty("accountNumber").GetString().ShouldBe(source.Number);
        entry.GetProperty("balanceAfter").GetDecimal().ShouldBe(150m);
    }

    [Fact]
    public async Task TransactionDetail_Recipient_SeesOnlyOwnCreditEntry()
    {
        var (_, target, number) = await TransferForDetailAsync();
        await SignInAsCustomerAsync("bob@test.local");

        var detail = await GetDetailAsync(number);

        var entry = detail.GetProperty("ledgerEntries").EnumerateArray().ShouldHaveSingleItem();
        entry.GetProperty("direction").GetString().ShouldBe("Credit");
        entry.GetProperty("accountNumber").GetString().ShouldBe(target.Number);
        entry.GetProperty("balanceAfter").GetDecimal().ShouldBe(100m);
    }

    [Fact]
    public async Task TransactionDetail_Admin_SeesBothLedgerEntries()
    {
        var (_, _, number) = await TransferForDetailAsync();
        await LoginAsAdminAsync();

        var detail = await GetDetailAsync(number);

        detail.GetProperty("ledgerEntries").GetArrayLength().ShouldBe(2);
    }

    // Ada (250) sends 100 to Bob; the client ends signed in as Ada.
    private async Task<(TestAccount Source, TestAccount Target, string Number)> TransferForDetailAsync()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("ada@test.local");
        var number = (await ReadDataAsync(await TransferAsync(source.Id, target.Number, 100m))).GetProperty("transactionNumber").GetString()!;
        return (source, target, number);
    }

    private async Task<JsonElement> GetDetailAsync(string number)
    {
        var response = await Client.GetAsync($"/api/transactions/{number}", CancellationToken);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return await ReadDataAsync(response);
    }

    [Fact]
    public async Task TransactionDetail_NotParticipant_Returns404()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await CreateCustomerWithAccountAsync("eve@test.local", "11122233344");
        await FundAsync(source.Id, 250m);
        await SignInAsCustomerAsync("ada@test.local");
        var number = (await ReadDataAsync(await TransferAsync(source.Id, target.Number, 100m))).GetProperty("transactionNumber").GetString();

        await SignInAsCustomerAsync("eve@test.local");
        (await Client.GetAsync($"/api/transactions/{number}", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.NotFound);

        await SignInAsCustomerAsync("bob@test.local");
        (await Client.GetAsync($"/api/transactions/{number}", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task AdminTransactions_FilterByCustomer_ReturnsOnlyThatCustomers()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var bob = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        (await DepositAsync(ada.Id, 100m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await DepositAsync(ada.Id, 200m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await DepositAsync(bob.Id, 300m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        var adaCustomerId = await WithDbContextAsync(db => Task.FromResult(db.Accounts.Single(a => a.Id == ada.Id).CustomerId));

        var page = await GetPageAsync($"/api/transactions?customerId={adaCustomerId}");

        var items = page.GetProperty("items").EnumerateArray().ToList();
        items.Select(i => i.GetProperty("amount").GetDecimal()).Order().ShouldBe([100m, 200m]);
        items.ShouldAllBe(i => i.GetProperty("direction").ValueKind == JsonValueKind.Null);
        (await GetPageAsync("/api/transactions")).GetProperty("items").GetArrayLength().ShouldBe(3);

        await SignInAsCustomerAsync("ada@test.local");
        (await Client.GetAsync("/api/transactions", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task AdminTransactions_ShowBothParties_AccountHistoryDoesNot()
    {
        var source = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var target = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(source.Id, 1000m);
        await SignInAsCustomerAsync("ada@test.local");
        (await TransferAsync(source.Id, target.Number, 100m)).StatusCode.ShouldBe(HttpStatusCode.Created);

        await LoginAsAdminAsync();
        var items = (await GetPageAsync("/api/transactions")).GetProperty("items").EnumerateArray().ToList();
        var transfer = items.Single(i => i.GetProperty("type").GetString() == "Transfer");
        transfer.GetProperty("sourceAccountNumber").GetString().ShouldBe(source.Number);
        transfer.GetProperty("targetAccountNumber").GetString().ShouldBe(target.Number);
        var deposit = items.Single(i => i.GetProperty("type").GetString() == "Deposit");
        deposit.GetProperty("sourceAccountNumber").ValueKind.ShouldBe(JsonValueKind.Null);
        deposit.GetProperty("targetAccountNumber").GetString().ShouldBe(source.Number);

        var history = (await GetPageAsync($"/api/accounts/{source.Id}/transactions")).GetProperty("items").EnumerateArray().ToList();
        history.ShouldAllBe(i => i.GetProperty("sourceAccountNumber").ValueKind == JsonValueKind.Null
            && i.GetProperty("targetAccountNumber").ValueKind == JsonValueKind.Null);
    }

    [Fact]
    public async Task Export_ReturnsCsvWithHeaderAndAllMatchingRows()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        // More rows than one flush batch (500)
        var deposits = Enumerable.Range(0, 520).Select(i => Deposit(account.Id, 1.5m, BaseTime.AddSeconds(i))).ToArray();
        await InsertAsync(deposits);
        await InsertAsync(Withdrawal(account.Id, 7m, BaseTime.AddHours(1)));

        var response = await Client.GetAsync($"/api/accounts/{account.Id}/transactions/export?type=Deposit&pageSize=1", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("text/csv");
        var lines = (await response.Content.ReadAsStringAsync(CancellationToken)).Split('\n', StringSplitOptions.RemoveEmptyEntries);
        lines[0].ShouldStartWith("TransactionNumber,");
        lines.Length.ShouldBe(521);
        lines.Skip(1).ShouldAllBe(l => l.Contains(",Deposit,") && l.Contains(",1.50,"));
    }

    private sealed record Row(Guid Id, DateTime CreatedAt, decimal Amount);

    private async Task<JsonElement> GetPageAsync(string url)
    {
        var response = await Client.GetAsync(url, CancellationToken);
        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        return await ReadDataAsync(response);
    }

    // Follows nextCursor until hasMore is false; returns the rows of each page.
    private async Task<List<List<Row>>> GetAllPagesAsync(string url)
    {
        var pages = new List<List<Row>>();
        string? cursor = null;
        do
        {
            var page = await GetPageAsync(cursor is null ? url : $"{url}&cursor={cursor}");
            pages.Add(page.GetProperty("items").EnumerateArray()
                .Select(i => new Row(i.GetProperty("transactionId").GetGuid(), i.GetProperty("createdAt").GetDateTime(), i.GetProperty("amount").GetDecimal()))
                .ToList());
            cursor = page.GetProperty("hasMore").GetBoolean() ? page.GetProperty("nextCursor").GetString() : null;
        } while (cursor is not null && pages.Count < 50);

        return pages;
    }

    private static List<Guid> Ids(JsonElement page) =>
        page.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("transactionId").GetGuid()).ToList();

    // Inserts are allowed by the immutability triggers, so tests can place rows at fixed times.
    private Task InsertAsync(params FinancialTransaction[] transactions) =>
        WithDbContextAsync(async db =>
        {
            db.FinancialTransactions.AddRange(transactions);
            return await db.SaveChangesAsync(CancellationToken);
        });

    private static FinancialTransaction Deposit(Guid accountId, decimal amount, DateTime createdAt) =>
        Completed(TransactionType.Deposit, amount, null, accountId, createdAt);

    private static FinancialTransaction Withdrawal(Guid accountId, decimal amount, DateTime createdAt) =>
        Completed(TransactionType.Withdrawal, amount, accountId, null, createdAt);

    private static FinancialTransaction Completed(TransactionType type, decimal amount, Guid? sourceId, Guid? targetId, DateTime createdAt)
    {
        var transaction = FinancialTransaction.Start(TransactionNumberGenerator.Generate(DateOnly.FromDateTime(createdAt)), type, amount,
            Currency.TRY, sourceId, targetId, null, Guid.NewGuid(), null, "test", null, createdAt);
        transaction.Complete(createdAt);
        return transaction;
    }
}
