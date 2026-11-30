using System.Text.Json.Serialization;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Commands.ChangeAccountStatus;

public sealed record ChangeAccountStatusCommandRequest(AccountStatus Status) : ICommand<IDataResult<AccountResponse>>
{
    // Taken from the route, never from the body.
    [JsonIgnore]
    public Guid AccountId { get; init; }
}
