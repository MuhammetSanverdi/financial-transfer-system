using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.IntegrationTests.Persistence;

public sealed class MigrationTests(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task Migrations_ApplyOnEmptyDatabase_AllTablesExist()
    {
        var (tables, pending) = await WithDbContextAsync(async db =>
        {
            var tableNames = await db.Database
                .SqlQueryRaw<string>("""
                    SELECT table_name AS "Value" FROM information_schema.tables
                    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                    """)
                .ToListAsync(CancellationToken);
            var pendingMigrations = await db.Database.GetPendingMigrationsAsync(CancellationToken);
            return (tableNames, pendingMigrations.ToList());
        });

        pending.ShouldBeEmpty();
        string[] expected =
        [
            "customers", "accounts", "financial_transactions", "ledger_entries", "transfer_batches",
            "account_daily_summaries", "refresh_tokens", "asp_net_users", "asp_net_roles", "__EFMigrationsHistory"
        ];
        foreach (var table in expected)
        {
            tables.ShouldContain(table);
        }
    }
}
