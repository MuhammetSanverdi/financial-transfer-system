using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetTransferBatchById;

public sealed class GetTransferBatchByIdQueryHandler(ITransferBatchRepository batches)
    : IQueryHandler<GetTransferBatchByIdQueryRequest, IDataResult<TransferBatchDetailResponse>>
{
    public async Task<IDataResult<TransferBatchDetailResponse>> HandleAsync(GetTransferBatchByIdQueryRequest query, CancellationToken cancellationToken) =>
        await batches.GetDetailAsync(query.Id, cancellationToken) is { } batch
            ? new SuccessDataResult<TransferBatchDetailResponse>(batch)
            : new ErrorDataResult<TransferBatchDetailResponse>(ErrorType.NotFound, ResponseMessages.BatchNotFound);
}
