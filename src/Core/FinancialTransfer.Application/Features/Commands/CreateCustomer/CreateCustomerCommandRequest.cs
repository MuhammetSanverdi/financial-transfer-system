using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.CreateCustomer;

public sealed record CreateCustomerCommandRequest(
    string FirstName,
    string LastName,
    string IdentityNumber,
    string Email,
    string PhoneNumber,
    string InitialPassword) : ICommand<IDataResult<CustomerResponse>>;
