using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories;

public sealed class DailySummaryRepository(FinancialTransferDbContext context) : IDailySummaryRepository
{
    // One atomic statement: concurrent writers add to the row instead of overwriting each other's totals.
    public Task UpsertAsync(AccountDailySummaryDelta delta, CancellationToken cancellationToken) =>
        context.Database.ExecuteSqlAsync($"""
            INSERT INTO account_daily_summaries AS s
                (account_id, date, type, currency, completed_in_amount, completed_out_amount, completed_count, failed_count, failed_amount)
            VALUES ({delta.AccountId}, {delta.Date}, {(int)delta.Type}, {delta.Currency.ToString()}, {delta.InAmount}, {delta.OutAmount},
                {delta.CompletedCount}, {delta.FailedCount}, {delta.FailedAmount})
            ON CONFLICT (account_id, date, type) DO UPDATE SET
                completed_in_amount = s.completed_in_amount + EXCLUDED.completed_in_amount,
                completed_out_amount = s.completed_out_amount + EXCLUDED.completed_out_amount,
                completed_count = s.completed_count + EXCLUDED.completed_count,
                failed_count = s.failed_count + EXCLUDED.failed_count,
                failed_amount = s.failed_amount + EXCLUDED.failed_amount
            """, cancellationToken);
}
