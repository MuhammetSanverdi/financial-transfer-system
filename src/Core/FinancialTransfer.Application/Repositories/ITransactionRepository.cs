using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.Application.Repositories;

public interface ITransactionRepository
{
    Task<FinancialTransaction?> GetByIdempotencyKeyAsync(Guid userId, string idempotencyKey, CancellationToken cancellationToken);

    Task<IReadOnlyList<FinancialTransaction>> GetByBatchIdAsync(Guid batchId, CancellationToken cancellationToken);

    Task AddAsync(FinancialTransaction transaction, CancellationToken cancellationToken);

    Task AddRangeAsync(IEnumerable<FinancialTransaction> transactions, CancellationToken cancellationToken);

    Task AddLedgerEntriesAsync(IEnumerable<LedgerEntry> entries, CancellationToken cancellationToken);
}
