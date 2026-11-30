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
        if (detail is null)
        {
            return NotFound();
        }

        if (currentUser.IsAdmin)
        {
            return new SuccessDataResult<TransactionDetailResponse>(detail);
        }

        var own = currentUser.CustomerId is { } customerId
            ? (await accounts.GetByCustomerAsync(customerId, cancellationToken)).Select(a => a.AccountNumber).ToHashSet()
            : [];
        if (!CanView(detail, own))
        {
            return NotFound();
        }

        // Only the caller's own ledger entries, so the counterparty's balance stays private.
        return new SuccessDataResult<TransactionDetailResponse>(
            detail with { LedgerEntries = detail.LedgerEntries.Where(e => own.Contains(e.AccountNumber)).ToList() });
    }

    // Not a participant → same answer as missing, so transaction numbers cannot be probed.
    private static ErrorDataResult<TransactionDetailResponse> NotFound() =>
        new(ErrorType.NotFound, ResponseMessages.TransactionNotFound);

    // A customer sees a transaction with an own source account, or an own target unless it is a failed transfer.
    private static bool CanView(TransactionDetailResponse detail, HashSet<string> own)
    {
        if (detail.SourceAccountNumber is { } source && own.Contains(source))
        {
            return true;
        }

        // A failed transfer never reached the target, so its owner may not see it (same rule as the history).
        var failedTransfer = detail.Status == TransactionStatus.Failed && detail.SourceAccountNumber is not null;
        return !failedTransfer && detail.TargetAccountNumber is { } target && own.Contains(target);
    }
}
