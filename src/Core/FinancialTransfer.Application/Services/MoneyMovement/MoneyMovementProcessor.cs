using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Domain.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace FinancialTransfer.Application.Services.MoneyMovement;

// Shared by deposit, withdrawal and transfer. Callers authorize the accounts first.
public sealed class MoneyMovementProcessor(
    IUnitOfWork unitOfWork,
    IAccountRepository accountRepository,
    ITransactionRepository transactionRepository,
    ITransferBatchRepository transferBatchRepository,
    IDailySummaryRepository dailySummaryRepository,
    IBusinessCalendar businessCalendar,
    TimeProvider timeProvider,
    ILogger<MoneyMovementProcessor> logger)
{
    private const string IdempotencyIndex = "ux_financial_transactions_user_idempotency_key";
    private const string BatchIdempotencyIndex = "ux_transfer_batches_user_idempotency_key";

    public async Task<IDataResult<TransactionResultResponse>> ExecuteAsync(MoneyMovementRequest request, CancellationToken cancellationToken)
    {
        if (request.SourceAccountId is not null && request.SourceAccountId == request.TargetAccountId)
        {
            throw new ArgumentException("Source and target accounts must differ.", nameof(request));
        }

        // Canonical form, so different spellings of the same UUID are one key.
        request = request with { IdempotencyKey = Guid.Parse(request.IdempotencyKey).ToString("D") };
        var requestHash = RequestHasher.Hash(request.Type, request.SourceAccountId, request.TargetAccountId, request.Amount, request.Description);

        // ProcessAsync returns null when a concurrent request with the same key committed first; its outcome is replayed.
        return await FindPreviousOutcomeAsync(request, requestHash, cancellationToken)
               ?? await ProcessAsync(request, requestHash, cancellationToken)
               ?? await FindPreviousOutcomeAsync(request, requestHash, cancellationToken)
               ?? throw new InvalidOperationException("The idempotency key conflict could not be resolved.");
    }

    private async Task<IDataResult<TransactionResultResponse>?> FindPreviousOutcomeAsync(
        MoneyMovementRequest request, string requestHash, CancellationToken cancellationToken)
    {
        var existing = await transactionRepository.GetByIdempotencyKeyAsync(request.InitiatedByUserId, request.IdempotencyKey, cancellationToken);
        if (existing is null)
        {
            return null;
        }

        return existing.RequestHash == requestHash
            ? ToResult(existing, isReplay: true)
            : new ErrorDataResult<TransactionResultResponse>(ErrorType.Conflict, ResponseMessages.IdempotencyKeyReused);
    }

    private async Task<IDataResult<TransactionResultResponse>?> ProcessAsync(
        MoneyMovementRequest request, string requestHash, CancellationToken cancellationToken)
    {
        // Deposits are initiated on the target; withdrawals and transfers on the source.
        var initiatingAccountId = (request.SourceAccountId ?? request.TargetAccountId)
            ?? throw new ArgumentException("An account is required.", nameof(request));

        // Untracked read, so the later locking load is not served from the change tracker. Currency never changes.
        var initiatingAccount = await accountRepository.GetResponseAsync(initiatingAccountId, cancellationToken);
        if (initiatingAccount is null)
        {
            return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        await using var dbTransaction = await unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            var (now, businessDate) = ReadClock();
            var transaction = FinancialTransaction.Start(TransactionNumberGenerator.Generate(businessDate), request.Type, request.Amount,
                initiatingAccount.Currency, request.SourceAccountId, request.TargetAccountId, request.Description,
                request.InitiatedByUserId, request.IdempotencyKey, requestHash, batchId: null, now);
            await transactionRepository.AddAsync(transaction, cancellationToken);
            if (!await TryClaimIdempotencyKeyAsync(dbTransaction, IdempotencyIndex, cancellationToken))
            {
                return null;
            }

            var accountIds = new[] { request.SourceAccountId, request.TargetAccountId }.OfType<Guid>().ToArray();
            var accounts = await accountRepository.LockAccountsAsync(accountIds, cancellationToken);
            if (accounts.Count != accountIds.Length)
            {
                await dbTransaction.RollbackAsync(CancellationToken.None);
                return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
            }

            // Read after the lock, so created_at follows the order in which balances change.
            (now, businessDate) = ReadClock();
            var source = accounts.FirstOrDefault(a => a.Id == request.SourceAccountId);
            var target = accounts.FirstOrDefault(a => a.Id == request.TargetAccountId);

            var failure = request.Type switch
            {
                TransactionType.Deposit => target!.CheckCredit(target.Currency),
                TransactionType.Withdrawal => source!.CheckDebit(request.Amount, source.Currency),
                TransactionType.Transfer => source!.CheckDebit(request.Amount, source.Currency) ?? target!.CheckCredit(source.Currency),
                _ => throw new ArgumentOutOfRangeException(nameof(request), request.Type, null)
            };

            if (failure is { } reason)
            {
                transaction.Fail(reason, now);
                await dailySummaryRepository.UpsertAsync(new AccountDailySummaryDelta(initiatingAccountId, businessDate, request.Type,
                    transaction.Currency, InAmount: 0m, OutAmount: 0m, CompletedCount: 0, FailedCount: 1, FailedAmount: request.Amount), cancellationToken);
                logger.LogInformation("Transaction {TransactionNumber} failed: {FailureReason}", transaction.TransactionNumber, reason);
            }
            else
            {
                var entries = new List<LedgerEntry>(2);
                if (source is not null)
                {
                    source.Debit(request.Amount, now);
                    entries.Add(LedgerEntry.Create(source.Id, transaction.Id, EntryDirection.Debit, request.Amount, source.Balance, now));
                    await UpsertCompletedAsync(source, request, businessDate, initiatingAccountId, inAmount: 0m, outAmount: request.Amount, cancellationToken);
                }

                if (target is not null)
                {
                    target.Credit(request.Amount, now);
                    entries.Add(LedgerEntry.Create(target.Id, transaction.Id, EntryDirection.Credit, request.Amount, target.Balance, now));
                    await UpsertCompletedAsync(target, request, businessDate, initiatingAccountId, inAmount: request.Amount, outAmount: 0m, cancellationToken);
                }

                await transactionRepository.AddLedgerEntriesAsync(entries, cancellationToken);
                transaction.Complete(now);
            }

            await unitOfWork.SaveAsync(cancellationToken);
            await dbTransaction.CommitAsync(cancellationToken);
            return ToResult(transaction, isReplay: false);
        }
        catch
        {
            await dbTransaction.RollbackAsync(CancellationToken.None);
            throw;
        }
    }

    // All-or-nothing: every check runs on the locked rows before the first write, so a failed batch moves no money.
    public async Task<IDataResult<BatchTransferResponse>> ExecuteBatchAsync(Guid initiatedByUserId, Guid sourceAccountId,
        IReadOnlyList<(Guid TargetAccountId, decimal Amount)> items, string? description, string idempotencyKey, CancellationToken cancellationToken)
    {
        if (items.Count == 0 || items.Any(i => i.TargetAccountId == sourceAccountId) || items.DistinctBy(i => i.TargetAccountId).Count() != items.Count)
        {
            throw new ArgumentException("A batch needs distinct targets that differ from the source.", nameof(items));
        }

        var request = new BatchRequest(initiatedByUserId, sourceAccountId, items, description,
            Guid.Parse(idempotencyKey).ToString("D"), RequestHasher.HashBatch(sourceAccountId, items, description));

        return await FindPreviousBatchOutcomeAsync(request, cancellationToken)
               ?? await ProcessBatchAsync(request, cancellationToken)
               ?? await FindPreviousBatchOutcomeAsync(request, cancellationToken)
               ?? throw new InvalidOperationException("The idempotency key conflict could not be resolved.");
    }

    private async Task<IDataResult<BatchTransferResponse>?> FindPreviousBatchOutcomeAsync(BatchRequest request, CancellationToken cancellationToken)
    {
        var existing = await transferBatchRepository.GetByIdempotencyKeyAsync(request.InitiatedByUserId, request.IdempotencyKey, cancellationToken);
        if (existing is null)
        {
            return null;
        }

        if (existing.RequestHash != request.RequestHash)
        {
            return new ErrorDataResult<BatchTransferResponse>(ErrorType.Conflict, ResponseMessages.IdempotencyKeyReused);
        }

        // Same hash means the same ordered items, so the request restores the original response order.
        var order = request.Items.Select((item, index) => (item.TargetAccountId, index)).ToDictionary(x => x.TargetAccountId, x => x.index);
        var transactions = await transactionRepository.GetByBatchIdAsync(existing.Id, cancellationToken);
        return ToBatchResult(existing, transactions.OrderBy(t => order[t.TargetAccountId!.Value]).ToList(), isReplay: true);
    }

    private async Task<IDataResult<BatchTransferResponse>?> ProcessBatchAsync(BatchRequest request, CancellationToken cancellationToken)
    {
        await using var dbTransaction = await unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            var (now, businessDate) = ReadClock();
            var totalAmount = request.Items.Sum(i => i.Amount);
            var batch = TransferBatch.Start(request.SourceAccountId, request.Items.Count, totalAmount, request.IdempotencyKey,
                request.RequestHash, request.InitiatedByUserId, now);
            await transferBatchRepository.AddAsync(batch, cancellationToken);
            if (!await TryClaimIdempotencyKeyAsync(dbTransaction, BatchIdempotencyIndex, cancellationToken))
            {
                return null;
            }

            // One call, so all rows are locked in id order and two batches cannot deadlock.
            var accountIds = request.Items.Select(i => i.TargetAccountId).Prepend(request.SourceAccountId).ToArray();
            var accounts = (await accountRepository.LockAccountsAsync(accountIds, cancellationToken)).ToDictionary(a => a.Id);
            if (accounts.Count != accountIds.Length)
            {
                await dbTransaction.RollbackAsync(CancellationToken.None);
                return new ErrorDataResult<BatchTransferResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
            }

            // Read after the lock, so created_at follows the order in which balances change.
            (now, businessDate) = ReadClock();
            var source = accounts[request.SourceAccountId];
            var transactions = new List<FinancialTransaction>(request.Items.Count);
            if (CheckBatch(source, request.Items, accounts, totalAmount) is { } failure)
            {
                batch.Fail(failure.AccountNumber is null ? failure.Reason.ToString() : $"{failure.AccountNumber}: {failure.Reason}", now);
                // Counted per item, like a completed batch, so the failed share in the reports covers batches too.
                await dailySummaryRepository.UpsertAsync(new AccountDailySummaryDelta(source.Id, businessDate, TransactionType.Transfer,
                    source.Currency, InAmount: 0m, OutAmount: 0m, CompletedCount: 0, FailedCount: request.Items.Count, FailedAmount: totalAmount), cancellationToken);
                logger.LogInformation("Batch {BatchId} failed: {FailureReason} on account {AccountNumber}",
                    batch.Id, failure.Reason, MaskAccountNumber(failure.AccountNumber));
            }
            else
            {
                foreach (var (targetAccountId, amount) in request.Items)
                {
                    var target = accounts[targetAccountId];
                    // Items have no key of their own, so they carry the batch hash as a fingerprint.
                    var transaction = FinancialTransaction.Start(TransactionNumberGenerator.Generate(businessDate), TransactionType.Transfer, amount,
                        source.Currency, source.Id, target.Id, request.Description, request.InitiatedByUserId, idempotencyKey: null,
                        request.RequestHash, batch.Id, now);

                    source.Debit(amount, now);
                    target.Credit(amount, now);
                    transaction.Complete(now);
                    transactions.Add(transaction);
                    await transactionRepository.AddAsync(transaction, cancellationToken);
                    await transactionRepository.AddLedgerEntriesAsync([
                        LedgerEntry.Create(source.Id, transaction.Id, EntryDirection.Debit, amount, source.Balance, now),
                        LedgerEntry.Create(target.Id, transaction.Id, EntryDirection.Credit, amount, target.Balance, now)], cancellationToken);
                    // One save per item: EF sorts the inserts of a single save by key, which would scramble the ledger sequence.
                    await unitOfWork.SaveAsync(cancellationToken);

                    await dailySummaryRepository.UpsertAsync(new AccountDailySummaryDelta(target.Id, businessDate, TransactionType.Transfer,
                        target.Currency, InAmount: amount, OutAmount: 0m, CompletedCount: 0, FailedCount: 0, FailedAmount: 0m), cancellationToken);
                }

                // One summary write for the source: every item is a transfer it initiated.
                await dailySummaryRepository.UpsertAsync(new AccountDailySummaryDelta(source.Id, businessDate, TransactionType.Transfer,
                    source.Currency, InAmount: 0m, OutAmount: totalAmount, CompletedCount: transactions.Count, FailedCount: 0, FailedAmount: 0m), cancellationToken);
                batch.Complete(now);
            }

            await unitOfWork.SaveAsync(cancellationToken);
            await dbTransaction.CommitAsync(cancellationToken);
            return ToBatchResult(batch, transactions, isReplay: false);
        }
        catch
        {
            await dbTransaction.RollbackAsync(CancellationToken.None);
            throw;
        }
    }

    // Saves the Pending row. False when a concurrent request with the same key committed first; the caller then replays it.
    private async Task<bool> TryClaimIdempotencyKeyAsync(IUnitOfWorkTransaction dbTransaction, string indexName, CancellationToken cancellationToken)
    {
        try
        {
            await unitOfWork.SaveAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException exception) when (exception.IsUniqueViolation(indexName))
        {
            await dbTransaction.RollbackAsync(CancellationToken.None);
            logger.LogInformation("Idempotency key race lost on {IndexName}; replaying the committed outcome.", indexName);
            return false;
        }
    }

    private (DateTime Now, DateOnly BusinessDate) ReadClock()
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        return (now, businessCalendar.GetBusinessDate(now));
    }

    // The source is checked for the batch total; a source shortfall is reported without an account number.
    private static (string? AccountNumber, TransactionFailureReason Reason)? CheckBatch(Account source,
        IReadOnlyList<(Guid TargetAccountId, decimal Amount)> items, IReadOnlyDictionary<Guid, Account> accounts, decimal totalAmount)
    {
        if (source.CheckDebit(totalAmount, source.Currency) is { } sourceFailure)
        {
            return sourceFailure == TransactionFailureReason.InsufficientFunds
                ? (null, sourceFailure)
                : (source.AccountNumber, sourceFailure);
        }

        foreach (var (targetAccountId, _) in items)
        {
            var target = accounts[targetAccountId];
            if (target.CheckCredit(source.Currency) is { } targetFailure)
            {
                return (target.AccountNumber, targetFailure);
            }
        }

        return null;
    }

    // Logs keep only the last 4 digits of an account number.
    private static string MaskAccountNumber(string? accountNumber) =>
        accountNumber is null ? "-" : $"****{accountNumber[^4..]}";

    private static IDataResult<BatchTransferResponse> ToBatchResult(TransferBatch batch, IReadOnlyList<FinancialTransaction> transactions, bool isReplay)
    {
        var data = new BatchTransferResponse(batch.Id, batch.Status, batch.ItemCount, batch.TotalAmount, batch.FailureReason,
            transactions.Select(ToResponse).ToList())
        {
            IsReplay = isReplay
        };

        return batch.Status == TransactionStatus.Failed
            ? new ErrorDataResult<BatchTransferResponse>(data, ErrorType.BusinessRule, ResponseMessages.BatchFailed)
            : new SuccessDataResult<BatchTransferResponse>(data);
    }

    private sealed record BatchRequest(Guid InitiatedByUserId, Guid SourceAccountId, IReadOnlyList<(Guid TargetAccountId, decimal Amount)> Items,
        string? Description, string IdempotencyKey, string RequestHash);

    // Only the initiating account counts the transaction, so a transfer is not counted twice.
    private Task UpsertCompletedAsync(Account account, MoneyMovementRequest request, DateOnly businessDate, Guid initiatingAccountId,
        decimal inAmount, decimal outAmount, CancellationToken cancellationToken) =>
        dailySummaryRepository.UpsertAsync(new AccountDailySummaryDelta(account.Id, businessDate, request.Type, account.Currency,
            inAmount, outAmount, CompletedCount: account.Id == initiatingAccountId ? 1 : 0, FailedCount: 0, FailedAmount: 0m), cancellationToken);

    private static TransactionResultResponse ToResponse(FinancialTransaction transaction) =>
        new(transaction.Id, transaction.TransactionNumber, transaction.Type, transaction.Status,
            transaction.Amount, transaction.Currency, transaction.FailureReason, transaction.CreatedAt, transaction.CompletedAt);

    private static IDataResult<TransactionResultResponse> ToResult(FinancialTransaction transaction, bool isReplay)
    {
        var data = ToResponse(transaction) with { IsReplay = isReplay };

        return transaction.FailureReason is { } reason
            ? new ErrorDataResult<TransactionResultResponse>(data, ErrorType.BusinessRule, FailureMessage(reason))
            : new SuccessDataResult<TransactionResultResponse>(data);
    }

    private static string FailureMessage(TransactionFailureReason reason) => reason switch
    {
        TransactionFailureReason.InsufficientFunds => ResponseMessages.InsufficientFunds,
        TransactionFailureReason.AccountPassive => ResponseMessages.AccountPassive,
        TransactionFailureReason.CurrencyMismatch => ResponseMessages.CurrencyMismatch,
        _ => throw new ArgumentOutOfRangeException(nameof(reason), reason, null)
    };
}
