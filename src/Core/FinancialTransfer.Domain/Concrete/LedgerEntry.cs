using FinancialTransfer.Domain.Common;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Domain.Concrete;

public class LedgerEntry : ImmutableEntity
{
    public Guid AccountId { get; private set; }
    public Guid TransactionId { get; private set; }
    public EntryDirection Direction { get; private set; }
    public decimal Amount { get; private set; }
    public decimal BalanceAfter { get; private set; }

    protected LedgerEntry() { }

    public static LedgerEntry Create(Guid accountId, Guid transactionId, EntryDirection direction, decimal amount,
        decimal balanceAfter, DateTime now)
    {
        ArgumentOutOfRangeException.ThrowIfLessThanOrEqual(amount, 0m);
        return new()
        {
            AccountId = accountId,
            TransactionId = transactionId,
            Direction = direction,
            Amount = amount,
            BalanceAfter = balanceAfter,
            CreatedAt = now
        };
    }
}
