using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetCustomerAccounts;

public sealed record GetCustomerAccountsQueryRequest(Guid CustomerId) : IQuery<IDataResult<IReadOnlyList<AccountResponse>>>;
