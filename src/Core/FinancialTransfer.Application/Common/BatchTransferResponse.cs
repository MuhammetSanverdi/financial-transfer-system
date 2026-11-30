using System.Text.Json.Serialization;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record BatchTransferResponse(Guid BatchId, TransactionStatus Status, int ItemCount, decimal TotalAmount, string? FailureReason,
    IReadOnlyList<TransactionResultResponse> Transactions)
{
    // Tells the API to add the Idempotency-Replayed header; not part of the body.
    [JsonIgnore]
    public bool IsReplay { get; init; }
}
