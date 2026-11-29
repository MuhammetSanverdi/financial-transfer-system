using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class TransferBatchTests
{
    private static readonly DateTime Now = new(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc);

    private static TransferBatch NewBatch() =>
        TransferBatch.Start(Guid.NewGuid(), 3, 300m, "batch-key", "hash", Guid.NewGuid(), Now);

    [Fact]
    public void TransferBatchStart_ValidInput_IsPending()
    {
        var batch = NewBatch();

        batch.Status.ShouldBe(TransactionStatus.Pending);
        batch.ItemCount.ShouldBe(3);
        batch.TotalAmount.ShouldBe(300m);
        batch.IdempotencyKey.ShouldBe("batch-key");
        batch.RequestHash.ShouldBe("hash");
        batch.FailureReason.ShouldBeNull();
        batch.CreatedAt.ShouldBe(Now);
        batch.CompletedAt.ShouldBeNull();
    }

    [Fact]
    public void TransferBatchComplete_Pending_SetsCompleted()
    {
        var batch = NewBatch();

        batch.Complete(Now.AddSeconds(1));

        batch.Status.ShouldBe(TransactionStatus.Completed);
        batch.CompletedAt.ShouldBe(Now.AddSeconds(1));
    }

    [Fact]
    public void TransferBatchFail_Pending_SetsReason()
    {
        var batch = NewBatch();

        batch.Fail("InsufficientFunds", Now);

        batch.Status.ShouldBe(TransactionStatus.Failed);
        batch.FailureReason.ShouldBe("InsufficientFunds");
        batch.CompletedAt.ShouldBeNull();
    }

    [Fact]
    public void TransferBatchComplete_WhenAlreadyFailed_Throws()
    {
        var batch = NewBatch();
        batch.Fail("x", Now);

        Should.Throw<InvalidOperationException>(() => batch.Complete(Now));
    }

    [Fact]
    public void TransferBatchFail_WhenAlreadyCompleted_Throws()
    {
        var batch = NewBatch();
        batch.Complete(Now);

        Should.Throw<InvalidOperationException>(() => batch.Fail("x", Now));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void TransferBatchStart_NonPositiveTotal_Throws(int total)
    {
        Should.Throw<ArgumentOutOfRangeException>(() =>
            TransferBatch.Start(Guid.NewGuid(), 1, total, "k", "hash", Guid.NewGuid(), Now));
    }
}
