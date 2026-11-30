using System.Text.Json.Serialization;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.Deposit;

public sealed record DepositCommandRequest(Guid AccountId, decimal Amount, string? Description)
    : ICommand<IDataResult<TransactionResultResponse>>, IHandlesOwnTransaction
{
    // Taken from the Idempotency-Key header, never from the body.
    [JsonIgnore]
    public string IdempotencyKey { get; init; } = "";
}
