using System.Text.Json.Serialization;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record TransactionResultResponse(Guid TransactionId, string TransactionNumber, TransactionType Type, TransactionStatus Status,
    decimal Amount, Currency Currency, TransactionFailureReason? FailureReason, DateTime CreatedAt, DateTime? CompletedAt)
{
    // Tells the API to add the Idempotency-Replayed header; not part of the body.
    [JsonIgnore]
    public bool IsReplay { get; init; }
}
