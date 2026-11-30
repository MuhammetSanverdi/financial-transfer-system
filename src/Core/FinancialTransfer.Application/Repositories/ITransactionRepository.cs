using FinancialTransfer.Application.Common;
using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.Application.Repositories;

public interface ITransactionRepository
{
    Task<FinancialTransaction?> GetByIdempotencyKeyAsync(Guid userId, string idempotencyKey, CancellationToken cancellationToken);

    Task<IReadOnlyList<FinancialTransaction>> GetByBatchIdAsync(Guid batchId, CancellationToken cancellationToken);

    Task AddAsync(FinancialTransaction transaction, CancellationToken cancellationToken);

    Task AddRangeAsync(IEnumerable<FinancialTransaction> transactions, CancellationToken cancellationToken);

    Task AddLedgerEntriesAsync(IEnumerable<LedgerEntry> entries, CancellationToken cancellationToken);

    Task<CursorPagedResponse<TransactionHistoryItemResponse>> GetAccountHistoryAsync(Guid accountId, TransactionHistoryFilter filter,
        HistoryCursor? cursor, DateTime? fromUtc, DateTime? toUtc, CancellationToken cancellationToken);

    Task<CursorPagedResponse<TransactionHistoryItemResponse>> GetAllAsync(TransactionHistoryFilter filter, HistoryCursor? cursor,
        Guid? customerId, DateTime? fromUtc, DateTime? toUtc, CancellationToken cancellationToken);

    Task<TransactionDetailResponse?> GetDetailAsync(string transactionNumber, CancellationToken cancellationToken);

    IAsyncEnumerable<TransactionHistoryItemResponse> StreamAccountHistoryAsync(Guid accountId, TransactionHistoryFilter filter,
        DateTime? fromUtc, DateTime? toUtc, CancellationToken cancellationToken);
}
