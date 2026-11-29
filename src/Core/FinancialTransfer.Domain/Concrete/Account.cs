using FinancialTransfer.Domain.Common;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Domain.Concrete;

public class Account : SQLEntity
{
    public Guid CustomerId { get; private set; }
    public Customer Customer { get; private set; } = null!;
    public string AccountNumber { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public Currency Currency { get; private set; }
    public decimal Balance { get; private set; }
    public AccountStatus Status { get; private set; }
    // Concurrency token mapped to PostgreSQL xmin
    public uint Version { get; private set; }

    protected Account() { }

    public static Account Open(Guid customerId, string name, Currency currency, string accountNumber, DateTime now)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        ArgumentException.ThrowIfNullOrWhiteSpace(accountNumber);

        var account = new Account
        {
            CustomerId = customerId,
            Name = name,
            Currency = currency,
            AccountNumber = accountNumber,
            Balance = 0m,
            Status = AccountStatus.Active
        };
        account.MarkCreated(now);
        return account;
    }

    public TransactionFailureReason? CheckDebit(decimal amount, Currency currency)
    {
        if (Status == AccountStatus.Passive) return TransactionFailureReason.AccountPassive;
        if (Currency != currency) return TransactionFailureReason.CurrencyMismatch;
        if (Balance < amount) return TransactionFailureReason.InsufficientFunds;
        return null;
    }

    public TransactionFailureReason? CheckCredit(Currency currency)
    {
        if (Status == AccountStatus.Passive) return TransactionFailureReason.AccountPassive;
        if (Currency != currency) return TransactionFailureReason.CurrencyMismatch;
        return null;
    }

    public void Debit(decimal amount, DateTime now)
    {
        EnsurePositive(amount);
        var failure = CheckDebit(amount, Currency);
        if (failure is not null)
            throw new InvalidOperationException($"Debit rejected: {failure}.");

        Balance -= amount;
        MarkUpdated(now);
    }

    public void Credit(decimal amount, DateTime now)
    {
        EnsurePositive(amount);
        var failure = CheckCredit(Currency);
        if (failure is not null)
            throw new InvalidOperationException($"Credit rejected: {failure}.");

        Balance += amount;
        MarkUpdated(now);
    }

    public void Activate(DateTime now)
    {
        Status = AccountStatus.Active;
        MarkUpdated(now);
    }

    public void Deactivate(DateTime now)
    {
        Status = AccountStatus.Passive;
        MarkUpdated(now);
    }

    private static void EnsurePositive(decimal amount)
    {
        if (amount <= 0m)
            throw new InvalidOperationException("Amount must be greater than zero.");
    }
}
