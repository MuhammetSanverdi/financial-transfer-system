using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetMyAccounts;

public sealed class GetMyAccountsQueryHandler(IAccountRepository accounts, ICurrentUserService currentUser)
    : IQueryHandler<GetMyAccountsQueryRequest, IDataResult<IReadOnlyList<AccountResponse>>>
{
    public async Task<IDataResult<IReadOnlyList<AccountResponse>>> HandleAsync(GetMyAccountsQueryRequest query, CancellationToken cancellationToken) =>
        new SuccessDataResult<IReadOnlyList<AccountResponse>>(
            currentUser.CustomerId is { } customerId
                ? await accounts.GetByCustomerAsync(customerId, cancellationToken)
                : []);
}
