using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetCustomers;

public sealed record GetCustomersQueryRequest(string? Search, int Page = 1, int PageSize = 20)
    : IQuery<IDataResult<PagedResponse<CustomerListItemResponse>>>;
