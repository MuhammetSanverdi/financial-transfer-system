using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories;

public sealed class TransactionRepository(FinancialTransferDbContext context) : ITransactionRepository
{
    public Task<FinancialTransaction?> GetByIdempotencyKeyAsync(Guid userId, string idempotencyKey, CancellationToken cancellationToken) =>
        context.FinancialTransactions.AsNoTracking()
            .FirstOrDefaultAsync(t => t.InitiatedByUserId == userId && t.IdempotencyKey == idempotencyKey, cancellationToken);

    public async Task AddAsync(FinancialTransaction transaction, CancellationToken cancellationToken)
    {
        await context.FinancialTransactions.AddAsync(transaction, cancellationToken);
    }

    public Task AddLedgerEntriesAsync(IEnumerable<LedgerEntry> entries, CancellationToken cancellationToken) =>
        context.LedgerEntries.AddRangeAsync(entries, cancellationToken);
}
