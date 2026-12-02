using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record TransferBatchResponse(Guid Id, DateTime CreatedAt, Guid SourceAccountId, string SourceAccountNumber, string CustomerName,
    Currency Currency, int ItemCount, decimal TotalAmount, TransactionStatus Status, string? FailureReason);
