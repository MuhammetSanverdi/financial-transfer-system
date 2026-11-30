using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.IntegrationTests.Infrastructure;

public static class DatabaseReset
{
    // TRUNCATE, not DELETE: row-level immutability triggers reject DELETE
    public static async Task ResetAsync(FinancialTransferDbContext dbContext, CancellationToken cancellationToken)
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
