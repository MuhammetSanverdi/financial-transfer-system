using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Queries.GetTransactionDetail;

public sealed class GetTransactionDetailQueryHandler(ITransactionRepository transactions, IAccountRepository accounts, ICurrentUserService currentUser)
    : IQueryHandler<GetTransactionDetailQueryRequest, IDataResult<TransactionDetailResponse>>
{
    public async Task<IDataResult<TransactionDetailResponse>> HandleAsync(GetTransactionDetailQueryRequest query, CancellationToken cancellationToken)
    {
        var detail = await transactions.GetDetailAsync(query.TransactionNumber, cancellationToken);
        if (detail is null || !await CanViewAsync(detail, cancellationToken))
        {
            // Not a participant → same answer as missing, so transaction numbers cannot be probed.
            return new ErrorDataResult<TransactionDetailResponse>(ErrorType.NotFound, ResponseMessages.TransactionNotFound);
        }

        return new SuccessDataResult<TransactionDetailResponse>(detail);
    }

    // Admin sees every transaction; a customer one with an own source account, or an own target unless it is a failed transfer.
    private async Task<bool> CanViewAsync(TransactionDetailResponse detail, CancellationToken cancellationToken)
    {
        if (currentUser.IsAdmin)
        {
            return true;
        }

        if (currentUser.CustomerId is not { } customerId)
        {
            return false;
        }

        var own = (await accounts.GetByCustomerAsync(customerId, cancellationToken)).Select(a => a.AccountNumber).ToHashSet();
        if (detail.SourceAccountNumber is { } source && own.Contains(source))
        {
            return true;
        }

        // A failed transfer never reached the target, so its owner may not see it (same rule as the history).
        var failedTransfer = detail.Status == TransactionStatus.Failed && detail.SourceAccountNumber is not null;
        return !failedTransfer && detail.TargetAccountNumber is { } target && own.Contains(target);
    }
}
