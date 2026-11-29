using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class LedgerEntryTests
{
    [Fact]
    public void LedgerEntryCreate_ValidInput_SetsFields()
    {
        var accountId = Guid.NewGuid();
        var transactionId = Guid.NewGuid();
        var now = new DateTime(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc);

        var entry = LedgerEntry.Create(accountId, transactionId, EntryDirection.Credit, 25m, 125m, now);

        entry.AccountId.ShouldBe(accountId);
        entry.TransactionId.ShouldBe(transactionId);
        entry.Direction.ShouldBe(EntryDirection.Credit);
        entry.Amount.ShouldBe(25m);
        entry.BalanceAfter.ShouldBe(125m);
        entry.CreatedAt.ShouldBe(now);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void LedgerEntryCreate_NonPositiveAmount_Throws(int amount)
    {
        Should.Throw<ArgumentOutOfRangeException>(() =>
            LedgerEntry.Create(Guid.NewGuid(), Guid.NewGuid(), EntryDirection.Debit, amount, 0m, DateTime.UtcNow));
    }
}
