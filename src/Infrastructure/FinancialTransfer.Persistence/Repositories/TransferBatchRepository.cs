using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories;

public sealed class TransferBatchRepository(FinancialTransferDbContext context) : ITransferBatchRepository
{
    public Task<TransferBatch?> GetByIdempotencyKeyAsync(Guid userId, string idempotencyKey, CancellationToken cancellationToken) =>
        context.TransferBatches.AsNoTracking()
            .FirstOrDefaultAsync(b => b.InitiatedByUserId == userId && b.IdempotencyKey == idempotencyKey, cancellationToken);

    public async Task AddAsync(TransferBatch batch, CancellationToken cancellationToken)
    {
        await context.TransferBatches.AddAsync(batch, cancellationToken);
    }
}
