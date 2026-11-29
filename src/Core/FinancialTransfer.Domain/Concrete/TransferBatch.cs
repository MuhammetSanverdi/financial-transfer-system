using FinancialTransfer.Domain.Common;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Domain.Concrete;

public class TransferBatch : ImmutableEntity
{
    public Guid SourceAccountId { get; private set; }
    public int ItemCount { get; private set; }
    public decimal TotalAmount { get; private set; }
    public TransactionStatus Status { get; private set; }
    public string? FailureReason { get; private set; }
    public string IdempotencyKey { get; private set; } = string.Empty;
    public string RequestHash { get; private set; } = string.Empty;
    public Guid InitiatedByUserId { get; private set; }
    public DateTime? CompletedAt { get; private set; }

    protected TransferBatch() { }

    public static TransferBatch Start(Guid sourceAccountId, int itemCount, decimal totalAmount,
        string idempotencyKey, string requestHash, Guid initiatedByUserId, DateTime now)
    {
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(totalAmount, 0m);
        return new()
        {
            SourceAccountId = sourceAccountId,
            ItemCount = itemCount,
            TotalAmount = totalAmount,
            Status = TransactionStatus.Pending,
            IdempotencyKey = idempotencyKey,
            RequestHash = requestHash,
            InitiatedByUserId = initiatedByUserId,
            CreatedAt = now
        };
    }

    public void Complete(DateTime now)
    {
        EnsurePending();
        Status = TransactionStatus.Completed;
        CompletedAt = now;
    }

    public void Fail(string reason, DateTime now)
    {
        EnsurePending();
        Status = TransactionStatus.Failed;
        FailureReason = reason;
    }

    private void EnsurePending()
    {
        if (Status != TransactionStatus.Pending)
            throw new InvalidOperationException($"Batch is already {Status}.");
    }
}
