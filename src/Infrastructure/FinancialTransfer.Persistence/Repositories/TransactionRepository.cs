using System.Linq.Expressions;
using System.Runtime.CompilerServices;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories;

public sealed class TransactionRepository(FinancialTransferDbContext context) : ITransactionRepository
{
    public Task<FinancialTransaction?> GetByIdempotencyKeyAsync(Guid userId, string idempotencyKey, CancellationToken cancellationToken) =>
        context.FinancialTransactions.AsNoTracking()
            .FirstOrDefaultAsync(t => t.InitiatedByUserId == userId && t.IdempotencyKey == idempotencyKey, cancellationToken);

    public async Task<IReadOnlyList<FinancialTransaction>> GetByBatchIdAsync(Guid batchId, CancellationToken cancellationToken) =>
        await context.FinancialTransactions.AsNoTracking().Where(t => t.BatchId == batchId).ToListAsync(cancellationToken);

    public async Task AddAsync(FinancialTransaction transaction, CancellationToken cancellationToken)
    {
        await context.FinancialTransactions.AddAsync(transaction, cancellationToken);
    }

    public Task AddLedgerEntriesAsync(IEnumerable<LedgerEntry> entries, CancellationToken cancellationToken) =>
        context.LedgerEntries.AddRangeAsync(entries, cancellationToken);

    public async Task<CursorPagedResponse<TransactionHistoryItemResponse>> GetAccountHistoryAsync(Guid accountId, TransactionHistoryFilter filter,
        HistoryCursor? cursor, DateTime? fromUtc, DateTime? toUtc, CancellationToken cancellationToken)
    {
        var take = filter.PageSize + 1;
        // Two index-friendly branches instead of "source = id OR target = id"; each is already cut to one page.
        var debits = Sort(After(Filter(AccountRows(DebitSide(accountId), accountId), filter, fromUtc, toUtc), cursor), filter).Take(take);
        var credits = Sort(After(Filter(AccountRows(CreditSide(accountId), accountId), filter, fromUtc, toUtc), cursor), filter).Take(take);

        var rows = await Sort(debits.Concat(credits), filter).Take(take).ToListAsync(cancellationToken);
        return ToPage(rows, filter);
    }

    public async Task<CursorPagedResponse<TransactionHistoryItemResponse>> GetAllAsync(TransactionHistoryFilter filter, HistoryCursor? cursor,
        Guid? customerId, DateTime? fromUtc, DateTime? toUtc, CancellationToken cancellationToken)
    {
        var transactions = context.FinancialTransactions.AsNoTracking();
        if (customerId is { } id)
        {
            transactions = transactions.Where(t => context.Accounts.Any(a =>
                a.CustomerId == id && (a.Id == t.SourceAccountId || a.Id == t.TargetAccountId)));
        }

        // No account perspective here, so no direction, balance or counterparty; both parties instead.
        var rows = transactions.Select(t => new HistoryRow
        {
            Id = t.Id,
            TransactionNumber = t.TransactionNumber,
            Type = t.Type,
            Status = t.Status,
            Amount = t.Amount,
            Currency = t.Currency,
            Description = t.Description,
            FailureReason = t.FailureReason,
            CreatedAt = t.CreatedAt,
            CompletedAt = t.CompletedAt,
            SourceAccountNumber = context.Accounts.Where(a => a.Id == t.SourceAccountId).Select(a => a.AccountNumber).FirstOrDefault(),
            TargetAccountNumber = context.Accounts.Where(a => a.Id == t.TargetAccountId).Select(a => a.AccountNumber).FirstOrDefault()
        });

        var page = await Sort(After(Filter(rows, filter, fromUtc, toUtc), cursor), filter).Take(filter.PageSize + 1).ToListAsync(cancellationToken);
        return ToPage(page, filter);
    }

    public Task<TransactionDetailResponse?> GetDetailAsync(string transactionNumber, CancellationToken cancellationToken) =>
        context.FinancialTransactions.AsNoTracking()
            .Where(t => t.TransactionNumber == transactionNumber)
            .Select(t => new TransactionDetailResponse(t.Id, t.TransactionNumber, t.Type, t.Status, t.Amount, t.Currency, t.Description,
                t.FailureReason, t.CreatedAt, t.CompletedAt,
                context.Accounts.Where(a => a.Id == t.SourceAccountId).Select(a => a.AccountNumber).FirstOrDefault(),
                context.Accounts.Where(a => a.Id == t.TargetAccountId).Select(a => a.AccountNumber).FirstOrDefault(),
                t.BatchId,
                (from e in context.LedgerEntries
                 join a in context.Accounts on e.AccountId equals a.Id
                 where e.TransactionId == t.Id
                 orderby e.Direction, e.Id
                 select new LedgerEntryResponse(a.AccountNumber, e.Direction, e.Amount, e.BalanceAfter, e.CreatedAt)).ToList()))
            .FirstOrDefaultAsync(cancellationToken);

    public async IAsyncEnumerable<TransactionHistoryItemResponse> StreamAccountHistoryAsync(Guid accountId, TransactionHistoryFilter filter,
        DateTime? fromUtc, DateTime? toUtc, [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var debits = Filter(AccountRows(DebitSide(accountId), accountId), filter, fromUtc, toUtc);
        var credits = Filter(AccountRows(CreditSide(accountId), accountId), filter, fromUtc, toUtc);

        await foreach (var row in Sort(debits.Concat(credits), filter).AsAsyncEnumerable().WithCancellation(cancellationToken))
        {
            yield return ToResponse(row);
        }
    }

    private static Expression<Func<FinancialTransaction, bool>> DebitSide(Guid accountId) =>
        t => t.SourceAccountId == accountId;

    // A failed transfer never reached the target; showing it would leak the sender's state (e.g. InsufficientFunds)
    // and let anyone write rows into another account's history. A failed deposit has no source and stays visible.
    private static Expression<Func<FinancialTransaction, bool>> CreditSide(Guid accountId) =>
        t => t.TargetAccountId == accountId && (t.Status != TransactionStatus.Failed || t.SourceAccountId == null);

    // One side of an account's history. Same-account transfers are rejected, so a transaction is in only one branch
    // and has at most one ledger entry for the account.
    private IQueryable<HistoryRow> AccountRows(Expression<Func<FinancialTransaction, bool>> side, Guid accountId) =>
        from t in context.FinancialTransactions.AsNoTracking().Where(side)
        join e in context.LedgerEntries.Where(e => e.AccountId == accountId) on t.Id equals e.TransactionId into entries
        from entry in entries.DefaultIfEmpty()
        join a in context.Accounts on (t.SourceAccountId == accountId ? t.TargetAccountId : t.SourceAccountId) equals (Guid?)a.Id into counterparties
        from counterparty in counterparties.DefaultIfEmpty()
        select new HistoryRow
        {
            Id = t.Id,
            TransactionNumber = t.TransactionNumber,
            Type = t.Type,
            Status = t.Status,
            Direction = t.SourceAccountId == accountId ? EntryDirection.Debit : EntryDirection.Credit,
            Amount = t.Amount,
            Currency = t.Currency,
            BalanceAfter = entry == null ? null : entry.BalanceAfter,
            CounterpartyAccountNumber = counterparty == null ? null : counterparty.AccountNumber,
            Description = t.Description,
            FailureReason = t.FailureReason,
            CreatedAt = t.CreatedAt,
            CompletedAt = t.CompletedAt
        };

    private static IQueryable<HistoryRow> Filter(IQueryable<HistoryRow> rows, TransactionHistoryFilter filter, DateTime? fromUtc, DateTime? toUtc)
    {
        if (fromUtc is { } from) rows = rows.Where(r => r.CreatedAt >= from);
        if (toUtc is { } to) rows = rows.Where(r => r.CreatedAt < to);
        if (filter.Type is { } type) rows = rows.Where(r => r.Type == type);
        if (filter.Status is { } status) rows = rows.Where(r => r.Status == status);
        if (filter.MinAmount is { } min) rows = rows.Where(r => r.Amount >= min);
        if (filter.MaxAmount is { } max) rows = rows.Where(r => r.Amount <= max);
        return rows;
    }

    // Keyset predicate: rows strictly after the cursor in (sortKey, id) order.
    // Id breaks ties between equal sort keys, so no row is skipped or repeated across pages.
    private static IQueryable<HistoryRow> After(IQueryable<HistoryRow> rows, HistoryCursor? cursor)
    {
        if (cursor is null) return rows;

        var id = cursor.Id;
        switch (cursor.SortBy, cursor.SortDirection)
        {
            case (HistorySortBy.CreatedAt, SortDirection.Asc):
                var createdAfter = cursor.CreatedAt!.Value;
                return rows.Where(r => r.CreatedAt > createdAfter || (r.CreatedAt == createdAfter && r.Id > id));
            case (HistorySortBy.CreatedAt, SortDirection.Desc):
                var createdBefore = cursor.CreatedAt!.Value;
                return rows.Where(r => r.CreatedAt < createdBefore || (r.CreatedAt == createdBefore && r.Id < id));
            case (HistorySortBy.Amount, SortDirection.Asc):
                var amountAbove = cursor.Amount!.Value;
                return rows.Where(r => r.Amount > amountAbove || (r.Amount == amountAbove && r.Id > id));
            default:
                var amountBelow = cursor.Amount!.Value;
                return rows.Where(r => r.Amount < amountBelow || (r.Amount == amountBelow && r.Id < id));
        }
    }

    private static IQueryable<HistoryRow> Sort(IQueryable<HistoryRow> rows, TransactionHistoryFilter filter) =>
        (filter.SortBy, filter.SortDirection) switch
        {
            (HistorySortBy.CreatedAt, SortDirection.Asc) => rows.OrderBy(r => r.CreatedAt).ThenBy(r => r.Id),
            (HistorySortBy.CreatedAt, _) => rows.OrderByDescending(r => r.CreatedAt).ThenByDescending(r => r.Id),
            (HistorySortBy.Amount, SortDirection.Asc) => rows.OrderBy(r => r.Amount).ThenBy(r => r.Id),
            _ => rows.OrderByDescending(r => r.Amount).ThenByDescending(r => r.Id)
        };

    // One extra row was read to know whether another page exists; the cursor points at the last row returned.
    private static CursorPagedResponse<TransactionHistoryItemResponse> ToPage(List<HistoryRow> rows, TransactionHistoryFilter filter)
    {
        var hasMore = rows.Count > filter.PageSize;
        var items = rows.Take(filter.PageSize).ToList();
        var last = items.LastOrDefault();
        var nextCursor = hasMore && last is not null
            ? new HistoryCursor(filter.SortBy, filter.SortDirection,
                filter.SortBy == HistorySortBy.CreatedAt ? last.CreatedAt : null,
                filter.SortBy == HistorySortBy.Amount ? last.Amount : null,
                last.Id).Encode()
            : null;

        return new CursorPagedResponse<TransactionHistoryItemResponse>(items.Select(ToResponse).ToList(), nextCursor, hasMore);
    }

    private static TransactionHistoryItemResponse ToResponse(HistoryRow r) =>
        new(r.Id, r.TransactionNumber, r.Type, r.Status, r.Direction, r.Amount, r.Currency, r.BalanceAfter, r.CounterpartyAccountNumber,
            r.Description, r.FailureReason, r.CreatedAt, r.CompletedAt, r.SourceAccountNumber, r.TargetAccountNumber);

    // Member-init shape so EF can sort and UNION it before mapping to the response record.
    private sealed class HistoryRow
    {
        public Guid Id { get; init; }
        public string TransactionNumber { get; init; } = string.Empty;
        public TransactionType Type { get; init; }
        public TransactionStatus Status { get; init; }
        public EntryDirection? Direction { get; init; }
        public decimal Amount { get; init; }
        public Currency Currency { get; init; }
        public decimal? BalanceAfter { get; init; }
        public string? CounterpartyAccountNumber { get; init; }
        public string? Description { get; init; }
        public TransactionFailureReason? FailureReason { get; init; }
        public DateTime CreatedAt { get; init; }
        public DateTime? CompletedAt { get; init; }
        public string? SourceAccountNumber { get; init; }
        public string? TargetAccountNumber { get; init; }
    }
}
