using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

// Source/TargetAccountNumber are filled only in the admin list; an account's history uses CounterpartyAccountNumber.
public sealed record TransactionHistoryItemResponse(Guid TransactionId, string TransactionNumber, TransactionType Type, TransactionStatus Status,
    EntryDirection? Direction, decimal Amount, Currency Currency, decimal? BalanceAfter, string? CounterpartyAccountNumber, string? Description,
    TransactionFailureReason? FailureReason, DateTime CreatedAt, DateTime? CompletedAt, string? SourceAccountNumber, string? TargetAccountNumber);
