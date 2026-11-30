using FinancialTransfer.Persistence.Context;
using FinancialTransfer.Persistence.Seeding;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Infrastructure;

public static class DatabaseReset
{
    // Truncates all data, then re-seeds the admin user (roles are kept).
    public static async Task ResetAsync(IServiceProvider services, CancellationToken cancellationToken)
    {
        await TruncateAsync(services.GetRequiredService<FinancialTransferDbContext>(), cancellationToken);
        await services.GetRequiredService<DatabaseSeeder>().SeedAsync(cancellationToken);
    }

    // TRUNCATE, not DELETE: row-level immutability triggers reject DELETE
    private static async Task TruncateAsync(FinancialTransferDbContext dbContext, CancellationToken cancellationToken)
    {
        var tables = await dbContext.Database
            .SqlQueryRaw<string>("""
                SELECT table_name AS "Value"
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_type = 'BASE TABLE'
                  AND table_name NOT IN ('__EFMigrationsHistory', 'asp_net_roles')
                """)
            .ToListAsync(cancellationToken);

        if (tables.Count == 0) return;

        var tableList = string.Join(", ", tables.Select(t => $"\"{t}\""));
#pragma warning disable EF1002 // Table names come from information_schema, not user input
        await dbContext.Database.ExecuteSqlRawAsync(
            $"TRUNCATE TABLE {tableList} RESTART IDENTITY CASCADE", cancellationToken);
#pragma warning restore EF1002
    }
}
