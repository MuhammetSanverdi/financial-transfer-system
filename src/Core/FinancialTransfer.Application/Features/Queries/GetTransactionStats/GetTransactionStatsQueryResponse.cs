using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Queries.GetTransactionStats;

public sealed record TransactionStatsResponse(IReadOnlyList<TransactionTypeStats> ByType, int TotalCompleted, int TotalFailed, decimal SuccessRate);

public sealed record TransactionTypeStats(TransactionType Type, Currency Currency, int CompletedCount, int FailedCount, decimal CompletedAmount, decimal FailedAmount);
