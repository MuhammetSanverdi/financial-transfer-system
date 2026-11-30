using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;

namespace FinancialTransfer.Application.Features.Queries.GetAccountTransactions;

public sealed class GetAccountTransactionsQueryHandler(ITransactionRepository transactions, AccountAccessGuard guard, IBusinessCalendar calendar)
    : IQueryHandler<GetAccountTransactionsQueryRequest, IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>>
{
    public async Task<IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>> HandleAsync(GetAccountTransactionsQueryRequest query,
        CancellationToken cancellationToken)
    {
        if (!await guard.CanAccessAsync(query.AccountId, cancellationToken))
        {
            return new ErrorDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        // The validator has already checked the cursor.
        HistoryCursor? cursor = null;
        if (query.Filter.Cursor is { } value)
        {
            HistoryCursor.TryDecode(value, out cursor);
        }

        var (fromUtc, toUtc) = query.Filter.ToUtcRange(calendar);
        var page = await transactions.GetAccountHistoryAsync(query.AccountId, query.Filter, cursor, fromUtc, toUtc, cancellationToken);
        return new SuccessDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>(page);
    }
}
