using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetAccountTransactions;

public sealed record GetAccountTransactionsQueryRequest(Guid AccountId, TransactionHistoryFilter Filter)
    : IQuery<IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>>;
