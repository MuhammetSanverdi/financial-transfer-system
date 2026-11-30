using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.IntegrationTests.Infrastructure;
using FinancialTransfer.IntegrationTests.Transactions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Reports;

public sealed class ReportTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    private DateOnly Today => Factory.Services.GetRequiredService<IBusinessCalendar>().GetBusinessDate(DateTime.UtcNow);
    private string Range => $"from={Today.AddDays(-1):yyyy-MM-dd}&to={Today.AddDays(1):yyyy-MM-dd}";

    [Fact]
    public async Task Summary_AccountScope_CountsTransfersAsInAndOut()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var bob = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(ada.Id, 1000m);
        await SignInAsCustomerAsync("ada@test.local");
        (await TransferAsync(ada.Id, bob.Number, 300m)).StatusCode.ShouldBe(HttpStatusCode.Created);

        var sender = (await GetDataAsync($"/api/reports/summary?{Range}&accountId={ada.Id}")).GetProperty("currencies").EnumerateArray().Single();
        sender.GetProperty("currency").GetString().ShouldBe("TRY");
        sender.GetProperty("totalIn").GetDecimal().ShouldBe(1000m);
        sender.GetProperty("totalOut").GetDecimal().ShouldBe(300m);
        sender.GetProperty("internalTransferVolume").GetDecimal().ShouldBe(0m);
        sender.GetProperty("net").GetDecimal().ShouldBe(700m);

        await SignInAsCustomerAsync("bob@test.local");
        var receiver = (await GetDataAsync($"/api/reports/summary?{Range}")).GetProperty("currencies").EnumerateArray().Single();
        receiver.GetProperty("totalIn").GetDecimal().ShouldBe(300m);
        receiver.GetProperty("totalOut").GetDecimal().ShouldBe(0m);
    }

    [Fact]
    public async Task Summary_SystemWide_SeparatesInternalTransferVolume()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var bob = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(ada.Id, 1000m);
        (await WithdrawAsync(ada.Id, 200m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        await SignInAsCustomerAsync("ada@test.local");
        (await TransferAsync(ada.Id, bob.Number, 300m)).StatusCode.ShouldBe(HttpStatusCode.Created);

        await LoginAsAdminAsync();
        var summary = (await GetDataAsync($"/api/reports/summary?{Range}")).GetProperty("currencies").EnumerateArray().Single();

        summary.GetProperty("totalIn").GetDecimal().ShouldBe(1000m);
        summary.GetProperty("totalOut").GetDecimal().ShouldBe(200m);
        summary.GetProperty("internalTransferVolume").GetDecimal().ShouldBe(300m);
        summary.GetProperty("net").GetDecimal().ShouldBe(800m);
    }

    [Fact]
    public async Task Periodic_Weekly_BucketsByIsoWeek()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SeedSummaryAsync(account.Id, new DateOnly(2026, 11, 29), 100m);
        await SeedSummaryAsync(account.Id, new DateOnly(2026, 11, 30), 50m);

        var items = (await GetDataAsync($"/api/reports/periodic?period=weekly&from=2026-11-01&to=2026-11-30&accountId={account.Id}"))
            .EnumerateArray().ToList();

        items.Select(i => i.GetProperty("periodStart").GetString()).ShouldBe(["2026-11-23", "2026-11-30"]);
        items.Select(i => i.GetProperty("totalIn").GetDecimal()).ShouldBe([100m, 50m]);
    }

    [Fact]
    public async Task Periodic_Monthly_SumsDays()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SeedSummaryAsync(account.Id, new DateOnly(2026, 11, 2), 100m);
        await SeedSummaryAsync(account.Id, new DateOnly(2026, 11, 15), 25m);
        await SeedSummaryAsync(account.Id, new DateOnly(2026, 12, 1), 10m);

        var items = (await GetDataAsync($"/api/reports/periodic?period=monthly&from=2026-11-01&to=2026-12-31&accountId={account.Id}"))
            .EnumerateArray().ToList();

        items.Select(i => i.GetProperty("periodStart").GetString()).ShouldBe(["2026-11-01", "2026-12-01"]);
        items.Select(i => i.GetProperty("totalIn").GetDecimal()).ShouldBe([125m, 10m]);
        items[0].GetProperty("completedCount").GetInt32().ShouldBe(2);
    }

    [Fact]
    public async Task Statement_OpeningAndClosingBalances_AreCorrect()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await FundAsync(ada.Id, 1000m);
        (await WithdrawAsync(ada.Id, 200m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        await SignInAsCustomerAsync("ada@test.local");

        var today = (await GetDataAsync($"/api/reports/accounts/{ada.Id}/statement?{Range}"));
        today.GetProperty("accountNumber").GetString().ShouldBe(ada.Number);
        today.GetProperty("openingBalance").GetDecimal().ShouldBe(0m);
        today.GetProperty("closingBalance").GetDecimal().ShouldBe(800m);
        today.GetProperty("totalIn").GetDecimal().ShouldBe(1000m);
        today.GetProperty("totalOut").GetDecimal().ShouldBe(200m);
        var lines = today.GetProperty("lines").EnumerateArray().ToList();
        lines.Select(l => l.GetProperty("direction").GetString()).ShouldBe(["Credit", "Debit"]);
        lines.Select(l => l.GetProperty("balanceAfter").GetDecimal()).ShouldBe([1000m, 800m]);

        var later = await GetDataAsync($"/api/reports/accounts/{ada.Id}/statement?from={Today.AddDays(2):yyyy-MM-dd}&to={Today.AddDays(3):yyyy-MM-dd}");
        later.GetProperty("openingBalance").GetDecimal().ShouldBe(800m);
        later.GetProperty("closingBalance").GetDecimal().ShouldBe(800m);
        later.GetProperty("lines").GetArrayLength().ShouldBe(0);
    }

    [Fact]
    public async Task TransactionStats_CountsFailedOnceAndComputesSuccessRate()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var bob = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(ada.Id, 100m);
        await SignInAsCustomerAsync("ada@test.local");
        (await TransferAsync(ada.Id, bob.Number, 10m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await TransferAsync(ada.Id, bob.Number, 5000m)).StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);

        // Deposit + transfer completed, one failed transfer: the transfer is counted by its initiator only.
        var stats = await GetDataAsync($"/api/reports/transaction-stats?{Range}");

        stats.GetProperty("totalCompleted").GetInt32().ShouldBe(2);
        stats.GetProperty("totalFailed").GetInt32().ShouldBe(1);
        stats.GetProperty("successRate").GetDecimal().ShouldBe(0.6667m);
        var transfer = stats.GetProperty("byType").EnumerateArray().Single(t => t.GetProperty("type").GetString() == "Transfer");
        transfer.GetProperty("completedCount").GetInt32().ShouldBe(1);
        transfer.GetProperty("failedCount").GetInt32().ShouldBe(1);
        transfer.GetProperty("completedAmount").GetDecimal().ShouldBe(10m);
        transfer.GetProperty("failedAmount").GetDecimal().ShouldBe(5000m);
    }

    [Fact]
    public async Task TransactionStats_ThreeCompletedOneFailed_SuccessRateIsThreeQuarters()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await FundAsync(ada.Id, 100m);
        (await WithdrawAsync(ada.Id, 10m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await WithdrawAsync(ada.Id, 10m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        (await WithdrawAsync(ada.Id, 5000m)).StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);

        var stats = await GetDataAsync($"/api/reports/transaction-stats?{Range}&accountId={ada.Id}");

        stats.GetProperty("totalCompleted").GetInt32().ShouldBe(3);
        stats.GetProperty("totalFailed").GetInt32().ShouldBe(1);
        stats.GetProperty("successRate").GetDecimal().ShouldBe(0.75m);
    }

    [Fact]
    public async Task Statement_BatchFromOneSource_LinesFollowBalanceOrderAndClosingMatchesBalance()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var targets = new List<TestAccount>();
        for (var i = 0; i < 8; i++)
        {
            targets.Add(await CreateCustomerWithAccountAsync($"t{i}@test.local", $"2000000000{i}"));
        }

        await FundAsync(ada.Id, 1000m);
        await SignInAsCustomerAsync("ada@test.local");
        var amounts = new[] { 10m, 20m, 30m, 40m, 50m, 60m, 70m, 80m };
        var batch = await PostMoneyAsync("transfers/batch", new
        {
            sourceAccountId = ada.Id,
            items = targets.Select((t, i) => new { targetAccountNumber = t.Number, amount = amounts[i] })
        }, NewKey());
        batch.StatusCode.ShouldBe(HttpStatusCode.Created);

        var statement = await GetDataAsync($"/api/reports/accounts/{ada.Id}/statement?{Range}");

        var balances = statement.GetProperty("lines").EnumerateArray().Select(l => l.GetProperty("balanceAfter").GetDecimal()).ToList();
        balances.ShouldBe([1000m, 990m, 970m, 940m, 900m, 850m, 790m, 720m, 640m]);
        statement.GetProperty("closingBalance").GetDecimal().ShouldBe(await GetBalanceAsync(ada.Id));
    }

    [Fact]
    public async Task Reports_MissingFromOrTo_Returns400()
    {
        await LoginAsAdminAsync();

        foreach (var query in new[] { "", "from=2026-11-01", "to=2026-11-30" })
        {
            var response = await Client.GetAsync($"/api/reports/summary?{query}", CancellationToken);
            response.StatusCode.ShouldBe(HttpStatusCode.BadRequest, query);
            (await response.Content.ReadAsStringAsync(CancellationToken)).ShouldContain("not provided");
        }
    }

    [Fact]
    public async Task TransactionStats_MixedCurrencies_AreNotAddedTogether()
    {
        var tryAccount = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var usdAccount = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321", "USD");
        await FundAsync(tryAccount.Id, 100m);
        (await DepositAsync(usdAccount.Id, 7m)).StatusCode.ShouldBe(HttpStatusCode.Created);

        var byType = (await GetDataAsync($"/api/reports/transaction-stats?{Range}")).GetProperty("byType").EnumerateArray().ToList();

        byType.Select(t => (t.GetProperty("currency").GetString(), t.GetProperty("completedAmount").GetDecimal()))
            .ShouldBe([("TRY", 100m), ("USD", 7m)], ignoreOrder: true);
    }

    [Fact]
    public async Task Reports_CustomerRequestingOtherAccount_Returns404()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await SignInAsCustomerAsync("bob@test.local");

        foreach (var url in new[]
                 {
                     $"/api/reports/summary?{Range}&accountId={ada.Id}",
                     $"/api/reports/periodic?period=daily&{Range}&accountId={ada.Id}",
                     $"/api/reports/transaction-stats?{Range}&accountId={ada.Id}",
                     $"/api/reports/accounts/{ada.Id}/statement?{Range}"
                 })
        {
            (await Client.GetAsync(url, CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.NotFound, url);
        }
    }

    [Fact]
    public async Task Reports_RangeOver366Days_Returns400()
    {
        await LoginAsAdminAsync();

        (await Client.GetAsync("/api/reports/summary?from=2025-01-01&to=2026-11-30", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await Client.GetAsync("/api/reports/summary?from=2026-11-30&to=2026-11-01", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await Client.GetAsync("/api/reports/summary?from=2025-11-29&to=2026-11-30", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await Client.GetAsync("/api/reports/summary?from=2025-11-30&to=2026-11-30", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Reports_Unauthenticated_Returns401()
    {
        (await Client.GetAsync($"/api/reports/summary?{Range}", CancellationToken)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Reports_RepeatedRequest_IsCachedPerUserAndNeverSharedAcrossUsers()
    {
        var ada = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        await FundAsync(ada.Id, 1000m);
        await using var cachedFactory = Factory.WithWebHostBuilder(b => b.UseSetting("Reporting:CacheSeconds", "60"));
        var url = $"/api/reports/summary?{Range}";

        await SignInAsCustomerAsync("ada@test.local");
        using var adaClient = NewClient(cachedFactory);
        (await GetTotalInAsync(adaClient, url)).ShouldBe(1000m);

        await LoginAsAdminAsync();
        (await DepositAsync(ada.Id, 500m)).StatusCode.ShouldBe(HttpStatusCode.Created);
        await LoginAsCustomerAsync("ada@test.local");
        (await GetTotalInAsync(adaClient, url)).ShouldBe(1000m);

        // Same URL, other user: must be bob's own (empty) report, not ada's cached one.
        await SignInAsCustomerAsync("bob@test.local");
        using var bobClient = NewClient(cachedFactory);
        var bob = (await ReadDataAsync(await bobClient.GetAsync(url, CancellationToken))).GetProperty("currencies");
        bob.GetArrayLength().ShouldBe(0);
    }

    private HttpClient NewClient(WebApplicationFactory<Program> host)
    {
        var client = host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        client.DefaultRequestHeaders.Authorization = Client.DefaultRequestHeaders.Authorization;
        return client;
    }

    private static async Task<decimal> GetTotalInAsync(HttpClient client, string url) =>
        (await ReadDataAsync(await client.GetAsync(url, CancellationToken))).GetProperty("currencies").EnumerateArray().Single().GetProperty("totalIn").GetDecimal();

    private async Task<JsonElement> GetDataAsync(string url)
    {
        var response = await Client.GetAsync(url, CancellationToken);
        response.StatusCode.ShouldBe(HttpStatusCode.OK, await response.Content.ReadAsStringAsync(CancellationToken));
        return await ReadDataAsync(response);
    }

    private Task<int> SeedSummaryAsync(Guid accountId, DateOnly date, decimal amountIn) =>
        WithDbContextAsync(async db =>
        {
            db.AccountDailySummaries.Add(new AccountDailySummary
            {
                AccountId = accountId, Date = date, Type = TransactionType.Deposit, Currency = Currency.TRY,
                CompletedInAmount = amountIn, CompletedCount = 1
            });
            return await db.SaveChangesAsync(CancellationToken);
        });
}
