using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;

namespace FinancialTransfer.Application.Features.Queries.GetAccountById;

public sealed class GetAccountByIdQueryHandler(IAccountRepository accounts, AccountAccessGuard guard)
    : IQueryHandler<GetAccountByIdQueryRequest, IDataResult<AccountResponse>>
{
    public async Task<IDataResult<AccountResponse>> HandleAsync(GetAccountByIdQueryRequest query, CancellationToken cancellationToken)
    {
        // Someone else's account is reported as not found, so existence is not leaked.
        var account = await guard.CanAccessAsync(query.Id, cancellationToken)
            ? await accounts.GetResponseAsync(query.Id, cancellationToken)
            : null;

        return account is null
            ? new ErrorDataResult<AccountResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound)
            : new SuccessDataResult<AccountResponse>(account);
    }
}
