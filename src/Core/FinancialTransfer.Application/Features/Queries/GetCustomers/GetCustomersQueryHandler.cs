using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetCustomers;

public sealed class GetCustomersQueryHandler(ICustomerRepository customers)
    : IQueryHandler<GetCustomersQueryRequest, IDataResult<PagedResponse<CustomerListItemResponse>>>
{
    public async Task<IDataResult<PagedResponse<CustomerListItemResponse>>> HandleAsync(GetCustomersQueryRequest query, CancellationToken cancellationToken) =>
        new SuccessDataResult<PagedResponse<CustomerListItemResponse>>(
            await customers.SearchAsync(query.Search, query.Page, query.PageSize, cancellationToken));
}
