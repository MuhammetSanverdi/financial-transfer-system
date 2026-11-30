using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetTransactionDetail;

public sealed record GetTransactionDetailQueryRequest(string TransactionNumber) : IQuery<IDataResult<TransactionDetailResponse>>;
