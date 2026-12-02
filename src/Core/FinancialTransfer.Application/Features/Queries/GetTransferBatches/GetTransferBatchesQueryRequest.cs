using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Queries.GetTransferBatches;

public sealed record GetTransferBatchesQueryRequest(TransactionStatus? Status, int Page = 1, int PageSize = 20)
    : IQuery<IDataResult<PagedResponse<TransferBatchResponse>>>;
