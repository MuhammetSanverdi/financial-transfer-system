using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetCustomerById;

public sealed class GetCustomerByIdQueryHandler(ICustomerRepository customers)
    : IQueryHandler<GetCustomerByIdQueryRequest, IDataResult<CustomerResponse>>
{
    public async Task<IDataResult<CustomerResponse>> HandleAsync(GetCustomerByIdQueryRequest query, CancellationToken cancellationToken) =>
        await customers.GetDetailAsync(query.Id, cancellationToken) is { } customer
            ? new SuccessDataResult<CustomerResponse>(customer)
            : new ErrorDataResult<CustomerResponse>(ErrorType.NotFound, ResponseMessages.CustomerNotFound);
}
