using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetTransactions;

// Admin only (enforced by the route policy).
public sealed class GetTransactionsQueryHandler(ITransactionRepository transactions, IBusinessCalendar calendar)
    : IQueryHandler<GetTransactionsQueryRequest, IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>>
{
    public async Task<IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>> HandleAsync(GetTransactionsQueryRequest query,
        CancellationToken cancellationToken)
    {
        // The validator has already checked the cursor.
        HistoryCursor? cursor = null;
        if (query.Filter.Cursor is { } value)
        {
            HistoryCursor.TryDecode(value, out cursor);
        }

        var (fromUtc, toUtc) = query.Filter.ToUtcRange(calendar);
        var page = await transactions.GetAllAsync(query.Filter, cursor, query.CustomerId, fromUtc, toUtc, cancellationToken);
        return new SuccessDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>(page);
    }
}
