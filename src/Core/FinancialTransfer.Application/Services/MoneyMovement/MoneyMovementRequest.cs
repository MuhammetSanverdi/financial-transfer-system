using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Services.MoneyMovement;

public sealed record MoneyMovementRequest(TransactionType Type, Guid InitiatedByUserId, Guid? SourceAccountId, Guid? TargetAccountId,
    decimal Amount, string? Description, string IdempotencyKey);
