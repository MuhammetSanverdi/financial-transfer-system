using System.Text.Json.Serialization;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Commands.CreateAccount;

public sealed record CreateAccountCommandRequest(string Name, Currency Currency) : ICommand<IDataResult<AccountResponse>>
{
    // Set by the admin route; the customer route falls back to the signed-in customer.
    [JsonIgnore]
    public Guid? CustomerId { get; init; }
}
