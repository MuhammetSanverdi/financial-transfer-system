using System.Text.Json.Serialization;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.UpdateCustomer;

public sealed record UpdateCustomerCommandRequest(string FirstName, string LastName, string Email, string PhoneNumber)
    : ICommand<IDataResult<CustomerResponse>>
{
    // Taken from the route, never from the body.
    [JsonIgnore]
    public Guid Id { get; init; }
}
