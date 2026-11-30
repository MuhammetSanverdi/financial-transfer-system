using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;

namespace FinancialTransfer.Application.Features.Queries.ExportAccountTransactions;

public sealed class ExportAccountTransactionsQueryHandler(ITransactionRepository transactions, AccountAccessGuard guard, IBusinessCalendar calendar)
    : IQueryHandler<ExportAccountTransactionsQueryRequest, IDataResult<IAsyncEnumerable<TransactionHistoryItemResponse>>>
{
    public async Task<IDataResult<IAsyncEnumerable<TransactionHistoryItemResponse>>> HandleAsync(ExportAccountTransactionsQueryRequest query,
        CancellationToken cancellationToken)
    {
        if (!await guard.CanAccessAsync(query.AccountId, cancellationToken))
        {
            return new ErrorDataResult<IAsyncEnumerable<TransactionHistoryItemResponse>>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        // Rows are read lazily while the caller writes the response.
        var (fromUtc, toUtc) = query.Filter.ToUtcRange(calendar);
        var rows = transactions.StreamAccountHistoryAsync(query.AccountId, query.Filter, fromUtc, toUtc, cancellationToken);
        return new SuccessDataResult<IAsyncEnumerable<TransactionHistoryItemResponse>>(rows);
    }
}
