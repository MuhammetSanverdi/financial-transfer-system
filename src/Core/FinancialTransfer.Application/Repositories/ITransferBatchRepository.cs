using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.Application.Repositories;

public interface ITransferBatchRepository
{
    Task<TransferBatch?> GetByIdempotencyKeyAsync(Guid userId, string idempotencyKey, CancellationToken cancellationToken);

    Task AddAsync(TransferBatch batch, CancellationToken cancellationToken);
}
