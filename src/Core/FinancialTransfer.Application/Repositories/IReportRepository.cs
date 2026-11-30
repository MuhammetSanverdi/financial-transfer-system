using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Queries.GetAccountStatement;
using FinancialTransfer.Application.Features.Queries.GetPeriodicReport;
using FinancialTransfer.Application.Features.Queries.GetSummaryReport;
using FinancialTransfer.Application.Features.Queries.GetTransactionStats;

namespace FinancialTransfer.Application.Repositories;

// Summary, periodic and stats read only account_daily_summaries; the statement reads ledger entries.
public interface IReportRepository
{
    Task<IReadOnlyList<CurrencySummary>> GetSummaryAsync(ReportScope scope, DateOnly from, DateOnly to, CancellationToken cancellationToken);

    Task<IReadOnlyList<PeriodicReportItem>> GetPeriodicAsync(ReportScope scope, ReportPeriod period, DateOnly from, DateOnly to,
        CancellationToken cancellationToken);

    // [fromUtc, toUtc) is half-open.
    Task<StatementData> GetStatementAsync(Guid accountId, DateTime fromUtc, DateTime toUtc, CancellationToken cancellationToken);

    Task<IReadOnlyList<TransactionTypeStats>> GetTransactionStatsAsync(ReportScope scope, DateOnly from, DateOnly to,
        CancellationToken cancellationToken);
}
