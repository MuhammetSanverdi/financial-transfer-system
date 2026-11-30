using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.LookupAccount;

public sealed class LookupAccountQueryHandler(IAccountRepository accounts)
    : IQueryHandler<LookupAccountQueryRequest, IDataResult<AccountLookupResponse>>
{
    public async Task<IDataResult<AccountLookupResponse>> HandleAsync(LookupAccountQueryRequest query, CancellationToken cancellationToken) =>
        await accounts.LookupAsync(query.AccountNumber, cancellationToken) is { } account
            ? new SuccessDataResult<AccountLookupResponse>(account)
            : new ErrorDataResult<AccountLookupResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
}
