namespace FinancialTransfer.Domain.Enums;

public enum TransactionFailureReason
{
    InsufficientFunds = 1,
    AccountPassive,
    CurrencyMismatch
}
