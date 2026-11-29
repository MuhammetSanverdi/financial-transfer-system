using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class FinancialTransactionTests
{
    private static readonly DateTime Now = new(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc);

    private static FinancialTransaction NewTransaction() =>
        FinancialTransaction.Start("FT202611290000000000", TransactionType.Transfer, 50m, Currency.TRY,
            Guid.NewGuid(), Guid.NewGuid(), "rent", Guid.NewGuid(), "key-1", "hash", null, Now);

    [Fact]
    public void FinancialTransactionStart_ValidInput_IsPending()
    {
        var tx = NewTransaction();

        tx.Status.ShouldBe(TransactionStatus.Pending);
        tx.CreatedAt.ShouldBe(Now);
        tx.CompletedAt.ShouldBeNull();
        tx.Amount.ShouldBe(50m);
        tx.IdempotencyKey.ShouldBe("key-1");
    }

    [Fact]
    public void FinancialTransactionStart_ValidInput_SetsAllFields()
    {
        var source = Guid.NewGuid();
        var target = Guid.NewGuid();
        var user = Guid.NewGuid();
        var batch = Guid.NewGuid();

        var tx = FinancialTransaction.Start("FT20261129ABCDEFGHJK", TransactionType.Transfer, 75.5m, Currency.EUR,
            source, target, "rent", user, null, "hash", batch, Now);

        tx.TransactionNumber.ShouldBe("FT20261129ABCDEFGHJK");
        tx.Type.ShouldBe(TransactionType.Transfer);
        tx.Currency.ShouldBe(Currency.EUR);
        tx.SourceAccountId.ShouldBe(source);
        tx.TargetAccountId.ShouldBe(target);
        tx.Description.ShouldBe("rent");
        tx.InitiatedByUserId.ShouldBe(user);
        tx.IdempotencyKey.ShouldBeNull();
        tx.RequestHash.ShouldBe("hash");
        tx.BatchId.ShouldBe(batch);
        tx.FailureReason.ShouldBeNull();
    }

    [Fact]
    public void FinancialTransactionComplete_Pending_SetsCompleted()
    {
        var tx = NewTransaction();
        var later = Now.AddSeconds(1);

        tx.Complete(later);

        tx.Status.ShouldBe(TransactionStatus.Completed);
        tx.CompletedAt.ShouldBe(later);
    }

    [Fact]
    public void FinancialTransactionComplete_WhenAlreadyFailed_Throws()
    {
        var tx = NewTransaction();
        tx.Fail(TransactionFailureReason.InsufficientFunds, Now);

        Should.Throw<InvalidOperationException>(() => tx.Complete(Now));
    }

    [Fact]
    public void FinancialTransactionFail_SetsReasonAndKeepsCompletedAtNull()
    {
        var tx = NewTransaction();

        tx.Fail(TransactionFailureReason.AccountPassive, Now);

        tx.Status.ShouldBe(TransactionStatus.Failed);
        tx.FailureReason.ShouldBe(TransactionFailureReason.AccountPassive);
        tx.CompletedAt.ShouldBeNull();
    }

    [Fact]
    public void FinancialTransactionFail_WhenAlreadyCompleted_Throws()
    {
        var tx = NewTransaction();
        tx.Complete(Now);

        Should.Throw<InvalidOperationException>(() => tx.Fail(TransactionFailureReason.AccountPassive, Now));
    }

    [Fact]
    public void FinancialTransactionFail_WhenAlreadyFailed_Throws()
    {
        var tx = NewTransaction();
        tx.Fail(TransactionFailureReason.InsufficientFunds, Now);

        Should.Throw<InvalidOperationException>(() => tx.Fail(TransactionFailureReason.AccountPassive, Now));
        tx.FailureReason.ShouldBe(TransactionFailureReason.InsufficientFunds);
    }

    [Fact]
    public void FinancialTransactionComplete_WhenAlreadyCompleted_Throws()
    {
        var tx = NewTransaction();
        tx.Complete(Now);

        Should.Throw<InvalidOperationException>(() => tx.Complete(Now));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void FinancialTransactionStart_NonPositiveAmount_Throws(int amount)
    {
        Should.Throw<ArgumentOutOfRangeException>(() =>
            FinancialTransaction.Start("FT1", TransactionType.Deposit, amount, Currency.TRY,
                null, Guid.NewGuid(), null, Guid.NewGuid(), null, "hash", null, Now));
    }
}
