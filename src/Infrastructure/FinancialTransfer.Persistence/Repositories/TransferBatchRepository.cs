using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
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

    public async Task<PagedResponse<TransferBatchResponse>> ListAsync(TransactionStatus? status, int page, int pageSize, CancellationToken cancellationToken)
    {
        var batches = context.TransferBatches.AsNoTracking();
        if (status is not null)
        {
            batches = batches.Where(b => b.Status == status);
        }

        var totalCount = await batches.CountAsync(cancellationToken);
        var items = await ToResponses(batches.OrderByDescending(b => b.CreatedAt).ThenByDescending(b => b.Id).Skip((page - 1) * pageSize).Take(pageSize))
            .ToListAsync(cancellationToken);
        return new PagedResponse<TransferBatchResponse>(items, page, pageSize, totalCount);
    }

    public async Task<TransferBatchDetailResponse?> GetDetailAsync(Guid id, CancellationToken cancellationToken)
    {
        var batch = await ToResponses(context.TransferBatches.AsNoTracking().Where(b => b.Id == id)).FirstOrDefaultAsync(cancellationToken);
        if (batch is null)
        {
            return null;
        }

        // Item ids are version 7 and created in request order.
        var items = await (
                from t in context.FinancialTransactions.AsNoTracking()
                where t.BatchId == id
                join a in context.Accounts on t.TargetAccountId equals a.Id
                join c in context.Customers on a.CustomerId equals c.Id
                orderby t.Id
                select new TransferBatchItemResponse(t.TransactionNumber, a.AccountNumber, c.FirstName + " " + c.LastName, t.Amount))
            .ToListAsync(cancellationToken);
        return new TransferBatchDetailResponse(batch, items);
    }

    // Ordering stays on the batches; the joins only add the source account and its owner.
    private IQueryable<TransferBatchResponse> ToResponses(IQueryable<TransferBatch> batches) =>
        from b in batches
        join a in context.Accounts on b.SourceAccountId equals a.Id
        join c in context.Customers on a.CustomerId equals c.Id
        select new TransferBatchResponse(b.Id, b.CreatedAt, a.Id, a.AccountNumber, c.FirstName + " " + c.LastName, a.Currency,
            b.ItemCount, b.TotalAmount, b.Status, b.FailureReason);
}
