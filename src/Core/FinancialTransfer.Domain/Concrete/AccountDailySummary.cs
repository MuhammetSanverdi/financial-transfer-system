using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Domain.Concrete;

// Written only through SQL upsert, so no behavior here
public class AccountDailySummary
{
    public Guid AccountId { get; set; }
    public DateOnly Date { get; set; }
    public TransactionType Type { get; set; }
    public Currency Currency { get; set; }
    public decimal CompletedInAmount { get; set; }
    public decimal CompletedOutAmount { get; set; }
    public int CompletedCount { get; set; }
    public int FailedCount { get; set; }
    public decimal FailedAmount { get; set; }
}
