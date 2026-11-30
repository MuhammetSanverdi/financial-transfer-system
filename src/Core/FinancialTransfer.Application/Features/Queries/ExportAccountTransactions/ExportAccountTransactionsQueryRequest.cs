using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.ExportAccountTransactions;

// Cursor and PageSize of the filter are ignored: the export streams every matching row.
public sealed record ExportAccountTransactionsQueryRequest(Guid AccountId, TransactionHistoryFilter Filter)
    : IQuery<IDataResult<IAsyncEnumerable<TransactionHistoryItemResponse>>>;
