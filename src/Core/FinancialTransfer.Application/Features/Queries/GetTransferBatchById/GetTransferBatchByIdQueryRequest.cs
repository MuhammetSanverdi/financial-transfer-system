using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetTransferBatchById;

public sealed record GetTransferBatchByIdQueryRequest(Guid Id) : IQuery<IDataResult<TransferBatchDetailResponse>>;
