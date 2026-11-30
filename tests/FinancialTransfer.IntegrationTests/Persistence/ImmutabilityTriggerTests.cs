using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Concrete.Identity;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Domain.Services;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FinancialTransfer.IntegrationTests.Persistence;

public sealed class ImmutabilityTriggerTests(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task LedgerEntry_Update_IsRejectedByTrigger()
    {
        await SeedTransactionWithLedgerEntryAsync();

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync("UPDATE ledger_entries SET amount = 1", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task LedgerEntry_Delete_IsRejectedByTrigger()
    {
        await SeedTransactionWithLedgerEntryAsync();

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync("DELETE FROM ledger_entries", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task FinancialTransaction_UpdateAfterCompleted_IsRejected()
    {
        var transactionId = await SeedTransactionWithLedgerEntryAsync();
        await WithDbContextAsync(async db =>
        {
            var transaction = await db.FinancialTransactions.SingleAsync(t => t.Id == transactionId, CancellationToken);
            transaction.Complete(DateTime.UtcNow);
            return await db.SaveChangesAsync(CancellationToken);
        });

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync(
                "UPDATE financial_transactions SET status = 3", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task FinancialTransaction_PendingToCompleted_IsAllowed()
    {
        var transactionId = await SeedTransactionWithLedgerEntryAsync();

        await WithDbContextAsync(async db =>
        {
            var transaction = await db.FinancialTransactions.SingleAsync(t => t.Id == transactionId, CancellationToken);
            transaction.Complete(DateTime.UtcNow);
            return await db.SaveChangesAsync(CancellationToken);
        });

        var status = await WithDbContextAsync(db => db.FinancialTransactions
            .Where(t => t.Id == transactionId).Select(t => t.Status).SingleAsync(CancellationToken));
        status.ShouldBe(TransactionStatus.Completed);
    }

    [Fact]
    public async Task FinancialTransaction_ChangeAmountWhilePending_IsRejected()
    {
        await SeedTransactionWithLedgerEntryAsync();

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync(
                "UPDATE financial_transactions SET amount = 999", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task FinancialTransaction_Delete_IsRejectedByTrigger()
    {
        await SeedTransactionWithLedgerEntryAsync();

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync("DELETE FROM financial_transactions", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task FinancialTransaction_PendingToFailedWithReason_IsAllowed()
    {
        var transactionId = await SeedTransactionWithLedgerEntryAsync();

        await WithDbContextAsync(async db =>
        {
            var transaction = await db.FinancialTransactions.SingleAsync(t => t.Id == transactionId, CancellationToken);
            transaction.Fail(TransactionFailureReason.InsufficientFunds, DateTime.UtcNow);
            return await db.SaveChangesAsync(CancellationToken);
        });

        var saved = await WithDbContextAsync(db => db.FinancialTransactions.AsNoTracking()
            .SingleAsync(t => t.Id == transactionId, CancellationToken));
        saved.Status.ShouldBe(TransactionStatus.Failed);
        saved.FailureReason.ShouldBe(TransactionFailureReason.InsufficientFunds);
    }

    [Fact]
    public async Task FinancialTransaction_InvalidStatus_IsRejected()
    {
        await SeedTransactionWithLedgerEntryAsync();

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync(
                "UPDATE financial_transactions SET status = 99", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task TransferBatch_UpdateAfterCompleted_IsRejected()
    {
        var batchId = await SeedTransferBatchAsync();
        await WithDbContextAsync(async db =>
        {
            var batch = await db.TransferBatches.SingleAsync(b => b.Id == batchId, CancellationToken);
            batch.Complete(DateTime.UtcNow);
            return await db.SaveChangesAsync(CancellationToken);
        });

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync(
                "UPDATE transfer_batches SET status = 3", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task TransferBatch_Delete_IsRejectedByTrigger()
    {
        await SeedTransferBatchAsync();

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlRawAsync("DELETE FROM transfer_batches", CancellationToken)));

        exception.MessageText.ShouldContain("immutable");
    }

    [Fact]
    public async Task Account_NegativeBalance_IsRejectedByCheckConstraint()
    {
        var accountId = await SeedAccountAsync();

        var exception = await Should.ThrowAsync<PostgresException>(() =>
            WithDbContextAsync(db => db.Database.ExecuteSqlAsync(
                $"UPDATE accounts SET balance = -1 WHERE id = {accountId}", CancellationToken)));

        exception.SqlState.ShouldBe(PostgresErrorCodes.CheckViolation);
        exception.ConstraintName.ShouldBe("ck_accounts_balance_non_negative");
    }

    private Task<Guid> SeedAccountAsync() =>
        WithDbContextAsync(async db =>
        {
            var now = DateTime.UtcNow;
            var user = new AppUser { Id = Guid.CreateVersion7(), UserName = "jane@test.local", Email = "jane@test.local" };
            var customer = Customer.Create("Jane", "Doe", "12345678901", "jane@test.local", "+905551112233", user.Id, now);
            var account = Account.Open(customer.Id, "Main", Currency.TRY, AccountNumberGenerator.Generate(), now);

            db.Users.Add(user);
            db.Customers.Add(customer);
            db.Accounts.Add(account);
            await db.SaveChangesAsync(CancellationToken);
            return account.Id;
        });

    private async Task<Guid> SeedTransferBatchAsync()
    {
        var accountId = await SeedAccountAsync();
        return await WithDbContextAsync(async db =>
        {
            var batch = TransferBatch.Start(accountId, 2, 50m, Guid.NewGuid().ToString(), "hash",
                Guid.CreateVersion7(), DateTime.UtcNow);
            db.TransferBatches.Add(batch);
            await db.SaveChangesAsync(CancellationToken);
            return batch.Id;
        });
    }

    private async Task<Guid> SeedTransactionWithLedgerEntryAsync()
    {
        var accountId = await SeedAccountAsync();
        return await WithDbContextAsync(async db =>
        {
            var now = DateTime.UtcNow;
            var transaction = FinancialTransaction.Start(TransactionNumberGenerator.Generate(DateOnly.FromDateTime(now)),
                TransactionType.Deposit, 100m, Currency.TRY, null, accountId, null, Guid.CreateVersion7(),
                Guid.NewGuid().ToString(), "hash", null, now);
            var entry = LedgerEntry.Create(accountId, transaction.Id, EntryDirection.Credit, 100m, 100m, now);

            db.FinancialTransactions.Add(transaction);
            db.LedgerEntries.Add(entry);
            await db.SaveChangesAsync(CancellationToken);
            return transaction.Id;
        });
    }
}
