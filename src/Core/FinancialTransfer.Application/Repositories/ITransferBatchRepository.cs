using FinancialTransfer.Application.Common;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Repositories;

public interface ITransferBatchRepository
{
    Task<TransferBatch?> GetByIdempotencyKeyAsync(Guid userId, string idempotencyKey, CancellationToken cancellationToken);

    Task AddAsync(TransferBatch batch, CancellationToken cancellationToken);

    Task<PagedResponse<TransferBatchResponse>> ListAsync(TransactionStatus? status, int page, int pageSize, CancellationToken cancellationToken);

    Task<TransferBatchDetailResponse?> GetDetailAsync(Guid id, CancellationToken cancellationToken);
}
