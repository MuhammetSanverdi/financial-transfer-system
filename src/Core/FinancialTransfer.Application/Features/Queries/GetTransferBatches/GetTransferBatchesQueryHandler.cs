using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetTransferBatches;

public sealed class GetTransferBatchesQueryHandler(ITransferBatchRepository batches)
    : IQueryHandler<GetTransferBatchesQueryRequest, IDataResult<PagedResponse<TransferBatchResponse>>>
{
    public async Task<IDataResult<PagedResponse<TransferBatchResponse>>> HandleAsync(GetTransferBatchesQueryRequest query, CancellationToken cancellationToken) =>
        new SuccessDataResult<PagedResponse<TransferBatchResponse>>(
            await batches.ListAsync(query.Status, query.Page, query.PageSize, cancellationToken));
}
