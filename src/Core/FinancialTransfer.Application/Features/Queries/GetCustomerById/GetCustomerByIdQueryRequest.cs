using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetCustomerById;

public sealed record GetCustomerByIdQueryRequest(Guid Id) : IQuery<IDataResult<CustomerResponse>>;
