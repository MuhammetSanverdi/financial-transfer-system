using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetTransactions;

public sealed record GetTransactionsQueryRequest(TransactionHistoryFilter Filter, Guid? CustomerId)
    : IQuery<IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>>;
