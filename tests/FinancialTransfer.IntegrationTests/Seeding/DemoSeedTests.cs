using FinancialTransfer.Domain.Enums;
using FinancialTransfer.IntegrationTests.Infrastructure;
using FinancialTransfer.Persistence.Seeding;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Seeding;

public sealed class DemoSeedTests(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task DemoSeed_WhenEnabled_CreatesCustomersAccountsAndConsistentLedger()
    {
        await SeedDemoDataAsync();

        var (customers, accounts, transactions, summaries, oldest) = await WithDbContextAsync(async db => (
            await db.Customers.CountAsync(CancellationToken),
            await db.Accounts.Select(a => new
                {
                    a.Balance,
                    a.Currency,
                    LedgerSum = db.LedgerEntries.Where(e => e.AccountId == a.Id)
                        .Sum(e => e.Direction == EntryDirection.Credit ? e.Amount : -e.Amount)
                })
                .ToListAsync(CancellationToken),
            await db.FinancialTransactions.CountAsync(CancellationToken),
            await db.AccountDailySummaries.CountAsync(CancellationToken),
            await db.FinancialTransactions.MinAsync(t => t.CreatedAt, CancellationToken)));

        customers.ShouldBe(5);
        accounts.Count.ShouldBe(10);
        accounts.Count(a => a.Currency == Currency.TRY).ShouldBe(5);
        accounts.ShouldAllBe(a => a.Balance > 0m && a.Balance == a.LedgerSum);
        transactions.ShouldBeGreaterThanOrEqualTo(5 * 25);
        summaries.ShouldBeGreaterThan(0);
        oldest.ShouldBeLessThan(DateTime.UtcNow.AddDays(-50));

        var login = await LoginAsAsync("demo1@financialtransfer.local", "Demo123!");
        login.GetProperty("mustChangePassword").GetBoolean().ShouldBeFalse();
    }

    [Fact]
    public async Task DemoSeed_RunTwice_IsIdempotent()
    {
        await SeedDemoDataAsync();
        var first = await CountAsync();

        await SeedDemoDataAsync();

        (await CountAsync()).ShouldBe(first);
    }

    private async Task SeedDemoDataAsync()
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<DatabaseSeeder>().SeedDemoDataAsync(CancellationToken);
    }

    private Task<(int Customers, int Accounts, int Transactions)> CountAsync() => WithDbContextAsync(async db => (
        await db.Customers.CountAsync(CancellationToken),
        await db.Accounts.CountAsync(CancellationToken),
        await db.FinancialTransactions.CountAsync(CancellationToken)));
}
