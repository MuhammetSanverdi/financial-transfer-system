using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Queries.GetAccountStatement;
using FinancialTransfer.Application.Features.Queries.GetPeriodicReport;
using FinancialTransfer.Application.Features.Queries.GetSummaryReport;
using FinancialTransfer.Application.Features.Queries.GetTransactionStats;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories;

public sealed class ReportRepository(FinancialTransferDbContext context) : IReportRepository
{
    public async Task<IReadOnlyList<CurrencySummary>> GetSummaryAsync(ReportScope scope, DateOnly from, DateOnly to,
        CancellationToken cancellationToken)
    {
        var rows = await Scoped(scope, from, to)
            .GroupBy(s => s.Currency)
            .Select(g => new
            {
                Currency = g.Key,
                SumIn = g.Sum(s => s.CompletedInAmount),
                SumOut = g.Sum(s => s.CompletedOutAmount),
                DepositIn = g.Where(s => s.Type == TransactionType.Deposit).Sum(s => s.CompletedInAmount),
                WithdrawalOut = g.Where(s => s.Type == TransactionType.Withdrawal).Sum(s => s.CompletedOutAmount),
                TransferOut = g.Where(s => s.Type == TransactionType.Transfer).Sum(s => s.CompletedOutAmount)
            })
            .OrderBy(r => r.Currency)
            .ToListAsync(cancellationToken);

        // System-wide, a transfer's in and out cancel out, so only external money is counted.
        return rows.Select(r => scope.IsSystemWide
                ? new CurrencySummary(r.Currency, r.DepositIn, r.WithdrawalOut, r.TransferOut, r.DepositIn - r.WithdrawalOut)
                : new CurrencySummary(r.Currency, r.SumIn, r.SumOut, 0m, r.SumIn - r.SumOut))
            .ToList();
    }

    public async Task<IReadOnlyList<PeriodicReportItem>> GetPeriodicAsync(ReportScope scope, ReportPeriod period, DateOnly from, DateOnly to,
        CancellationToken cancellationToken)
    {
        var days = await Scoped(scope, from, to)
            .GroupBy(s => new { s.Date, s.Currency })
            .Select(g => new
            {
                g.Key.Date,
                g.Key.Currency,
                SumIn = g.Sum(s => s.CompletedInAmount),
                SumOut = g.Sum(s => s.CompletedOutAmount),
                DepositIn = g.Where(s => s.Type == TransactionType.Deposit).Sum(s => s.CompletedInAmount),
                WithdrawalOut = g.Where(s => s.Type == TransactionType.Withdrawal).Sum(s => s.CompletedOutAmount),
                Completed = g.Sum(s => s.CompletedCount),
                Failed = g.Sum(s => s.FailedCount)
            })
            .ToListAsync(cancellationToken);

        // At most one row per day and currency comes back, so bucketing here is cheap.
        return days
            .GroupBy(d => (PeriodStart: PeriodStart(d.Date, period), d.Currency))
            .OrderBy(g => g.Key.PeriodStart).ThenBy(g => g.Key.Currency)
            .Select(g => new PeriodicReportItem(g.Key.PeriodStart, g.Key.Currency,
                g.Sum(d => scope.IsSystemWide ? d.DepositIn : d.SumIn),
                g.Sum(d => scope.IsSystemWide ? d.WithdrawalOut : d.SumOut),
                g.Sum(d => d.Completed), g.Sum(d => d.Failed)))
            .ToList();
    }

    public async Task<StatementData> GetStatementAsync(Guid accountId, DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken)
    {
        var entries = context.LedgerEntries.AsNoTracking().Where(e => e.AccountId == accountId);

        var opening = await entries.Where(e => e.CreatedAt < fromUtc)
            .OrderByDescending(e => e.Sequence)
            .Select(e => (decimal?)e.BalanceAfter)
            .FirstOrDefaultAsync(cancellationToken) ?? 0m;

        var lines = await (from e in entries.Where(e => e.CreatedAt >= fromUtc && e.CreatedAt < toUtc)
                join t in context.FinancialTransactions on e.TransactionId equals t.Id
                orderby e.Sequence
                select new StatementLineResponse(e.CreatedAt, t.TransactionNumber, t.Type, e.Direction, e.Amount, e.BalanceAfter, t.Description))
            .ToListAsync(cancellationToken);

        return new StatementData(opening, lines);
    }

    public async Task<IReadOnlyList<TransactionTypeStats>> GetTransactionStatsAsync(ReportScope scope, DateOnly from, DateOnly to,
        CancellationToken cancellationToken)
    {
        var rows = await Scoped(scope, from, to)
            .GroupBy(s => new { s.Type, s.Currency })
            .Select(g => new
            {
                g.Key.Type,
                g.Key.Currency,
                Completed = g.Sum(s => s.CompletedCount),
                Failed = g.Sum(s => s.FailedCount),
                SumIn = g.Sum(s => s.CompletedInAmount),
                SumOut = g.Sum(s => s.CompletedOutAmount),
                FailedAmount = g.Sum(s => s.FailedAmount)
            })
            .OrderBy(r => r.Type).ThenBy(r => r.Currency)
            .ToListAsync(cancellationToken);

        // A deposit only has an in side, the others only an out side; each amount is counted once.
        return rows.Select(r => new TransactionTypeStats(r.Type, r.Currency, r.Completed, r.Failed,
            r.Type == TransactionType.Deposit ? r.SumIn : r.SumOut, r.FailedAmount)).ToList();
    }

    private IQueryable<AccountDailySummary> Scoped(ReportScope scope, DateOnly from, DateOnly to)
    {
        var rows = context.AccountDailySummaries.AsNoTracking().Where(s => s.Date >= from && s.Date <= to);
        if (scope.AccountId is { } accountId)
        {
            rows = rows.Where(s => s.AccountId == accountId);
        }

        if (scope.CustomerId is { } customerId)
        {
            rows = rows.Where(s => context.Accounts.Any(a => a.Id == s.AccountId && a.CustomerId == customerId));
        }

        return rows;
    }

    // Weekly buckets start on Monday (ISO), same as date_trunc('week').
    private static DateOnly PeriodStart(DateOnly date, ReportPeriod period) => period switch
    {
        ReportPeriod.Weekly => date.AddDays(-(((int)date.DayOfWeek + 6) % 7)),
        ReportPeriod.Monthly => new DateOnly(date.Year, date.Month, 1),
        _ => date
    };
}
