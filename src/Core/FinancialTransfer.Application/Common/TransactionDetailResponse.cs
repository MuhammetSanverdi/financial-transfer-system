using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record TransactionDetailResponse(Guid TransactionId, string TransactionNumber, TransactionType Type, TransactionStatus Status,
    decimal Amount, Currency Currency, string? Description, TransactionFailureReason? FailureReason, DateTime CreatedAt, DateTime? CompletedAt,
    string? SourceAccountNumber, string? TargetAccountNumber, Guid? BatchId, IReadOnlyList<LedgerEntryResponse> LedgerEntries);
