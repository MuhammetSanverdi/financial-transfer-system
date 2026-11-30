using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetTransactionStats;

public sealed record GetTransactionStatsQueryRequest(DateOnly From, DateOnly To, Guid? AccountId, Guid? CustomerId)
    : IQuery<IDataResult<TransactionStatsResponse>>;
