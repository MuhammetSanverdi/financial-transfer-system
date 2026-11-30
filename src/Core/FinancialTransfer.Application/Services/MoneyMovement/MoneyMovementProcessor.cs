using System.Data.Common;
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
    IDailySummaryRepository dailySummaryRepository,
    IBusinessCalendar businessCalendar,
    TimeProvider timeProvider,
    ILogger<MoneyMovementProcessor> logger)
{
    private const string UniqueViolation = "23505";
    private const string IdempotencyIndex = "ux_financial_transactions_user_idempotency_key";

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

        // Untracked read, so the later FOR UPDATE load is not served from the change tracker. Currency never changes.
        var initiatingAccount = await accountRepository.GetResponseAsync(initiatingAccountId, cancellationToken);
        if (initiatingAccount is null)
        {
            return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        await using var dbTransaction = await unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            var now = timeProvider.GetUtcNow().UtcDateTime;
            var businessDate = businessCalendar.GetBusinessDate(now);
            var transaction = FinancialTransaction.Start(TransactionNumberGenerator.Generate(businessDate), request.Type, request.Amount,
                initiatingAccount.Currency, request.SourceAccountId, request.TargetAccountId, request.Description,
                request.InitiatedByUserId, request.IdempotencyKey, requestHash, batchId: null, now);
            await transactionRepository.AddAsync(transaction, cancellationToken);

            try
            {
                await unitOfWork.SaveAsync(cancellationToken);
            }
            catch (DbUpdateException exception) when (IsIdempotencyKeyViolation(exception))
            {
                await dbTransaction.RollbackAsync(CancellationToken.None);
                logger.LogInformation("Idempotency key race lost; replaying the committed outcome.");
                return null;
            }

            var accountIds = new[] { request.SourceAccountId, request.TargetAccountId }.OfType<Guid>().ToArray();
            var accounts = await accountRepository.LockForUpdateAsync(accountIds, cancellationToken);
            if (accounts.Count != accountIds.Length)
            {
                await dbTransaction.RollbackAsync(CancellationToken.None);
                return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
            }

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

    // Only the initiating account counts the transaction, so a transfer is not counted twice.
    private Task UpsertCompletedAsync(Account account, MoneyMovementRequest request, DateOnly businessDate, Guid initiatingAccountId,
        decimal inAmount, decimal outAmount, CancellationToken cancellationToken) =>
        dailySummaryRepository.UpsertAsync(new AccountDailySummaryDelta(account.Id, businessDate, request.Type, account.Currency,
            inAmount, outAmount, CompletedCount: account.Id == initiatingAccountId ? 1 : 0, FailedCount: 0, FailedAmount: 0m), cancellationToken);

    // Npgsql puts the PostgresException fields into Exception.Data, so Application needs no Npgsql reference.
    private static bool IsIdempotencyKeyViolation(DbUpdateException exception) =>
        exception.InnerException is DbException { SqlState: UniqueViolation } inner
        && inner.Data["ConstraintName"] as string == IdempotencyIndex;

    private static IDataResult<TransactionResultResponse> ToResult(FinancialTransaction transaction, bool isReplay)
    {
        var data = new TransactionResultResponse(transaction.Id, transaction.TransactionNumber, transaction.Type, transaction.Status,
            transaction.Amount, transaction.Currency, transaction.FailureReason, transaction.CreatedAt, transaction.CompletedAt)
        {
            IsReplay = isReplay
        };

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
