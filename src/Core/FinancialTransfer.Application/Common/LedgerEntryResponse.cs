using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record LedgerEntryResponse(string AccountNumber, EntryDirection Direction, decimal Amount, decimal BalanceAfter, DateTime CreatedAt);
