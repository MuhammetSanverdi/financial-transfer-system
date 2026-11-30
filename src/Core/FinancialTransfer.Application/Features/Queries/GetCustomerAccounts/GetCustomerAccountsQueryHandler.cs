using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.Application.Features.Queries.GetCustomerAccounts;

public sealed class GetCustomerAccountsQueryHandler(IAccountRepository accounts, IUnitOfWork unitOfWork)
    : IQueryHandler<GetCustomerAccountsQueryRequest, IDataResult<IReadOnlyList<AccountResponse>>>
{
    public async Task<IDataResult<IReadOnlyList<AccountResponse>>> HandleAsync(GetCustomerAccountsQueryRequest query, CancellationToken cancellationToken)
    {
        if (await unitOfWork.GetReadRepository<Customer>().GetByIdAsync(query.CustomerId, cancellationToken: cancellationToken) is null)
        {
            return new ErrorDataResult<IReadOnlyList<AccountResponse>>(ErrorType.NotFound, ResponseMessages.CustomerNotFound);
        }

        return new SuccessDataResult<IReadOnlyList<AccountResponse>>(await accounts.GetByCustomerAsync(query.CustomerId, cancellationToken));
    }
}
