using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

// Amounts and counts added to the (account, date, type) summary row.
public sealed record AccountDailySummaryDelta(Guid AccountId, DateOnly Date, TransactionType Type, Currency Currency,
    decimal InAmount, decimal OutAmount, int CompletedCount, int FailedCount, decimal FailedAmount);
