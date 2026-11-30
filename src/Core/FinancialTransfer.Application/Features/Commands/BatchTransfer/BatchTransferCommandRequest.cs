using System.Text.Json.Serialization;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.BatchTransfer;

public sealed record BatchTransferCommandRequest(Guid SourceAccountId, IReadOnlyList<BatchTransferItem> Items, string? Description)
    : ICommand<IDataResult<BatchTransferResponse>>, IHandlesOwnTransaction
{
    // Taken from the Idempotency-Key header, never from the body.
    [JsonIgnore]
    public string IdempotencyKey { get; init; } = "";
}
