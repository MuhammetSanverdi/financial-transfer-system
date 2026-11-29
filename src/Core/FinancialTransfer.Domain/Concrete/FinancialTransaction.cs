using FinancialTransfer.Domain.Common;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Domain.Concrete;

public class FinancialTransaction : ImmutableEntity
{
    public string TransactionNumber { get; private set; } = string.Empty;
    public TransactionType Type { get; private set; }
    public TransactionStatus Status { get; private set; }
    public decimal Amount { get; private set; }
    public Currency Currency { get; private set; }
    public Guid? SourceAccountId { get; private set; }
    public Guid? TargetAccountId { get; private set; }
    public string? Description { get; private set; }
    public TransactionFailureReason? FailureReason { get; private set; }
    public string? IdempotencyKey { get; private set; }
    public string RequestHash { get; private set; } = string.Empty;
    public Guid InitiatedByUserId { get; private set; }
    public Guid? BatchId { get; private set; }
    public DateTime? CompletedAt { get; private set; }

    protected FinancialTransaction() { }

    public static FinancialTransaction Start(string transactionNumber, TransactionType type, decimal amount,
        Currency currency, Guid? sourceAccountId, Guid? targetAccountId, string? description,
        Guid initiatedByUserId, string? idempotencyKey, string requestHash, Guid? batchId, DateTime now)
    {
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(amount, 0m);
        return new()
        {
            TransactionNumber = transactionNumber,
            Type = type,
            Status = TransactionStatus.Pending,
            Amount = amount,
            Currency = currency,
            SourceAccountId = sourceAccountId,
            TargetAccountId = targetAccountId,
            Description = description,
            IdempotencyKey = idempotencyKey,
            RequestHash = requestHash,
            InitiatedByUserId = initiatedByUserId,
            BatchId = batchId,
            CreatedAt = now
        };
    }

    public void Complete(DateTime now)
    {
        EnsurePending();
        Status = TransactionStatus.Completed;
        CompletedAt = now;
    }

    public void Fail(TransactionFailureReason reason, DateTime now)
    {
        EnsurePending();
        Status = TransactionStatus.Failed;
        FailureReason = reason;
    }

    private void EnsurePending()
    {
        if (Status != TransactionStatus.Pending)
            throw new InvalidOperationException($"Transaction is already {Status}.");
    }
}
