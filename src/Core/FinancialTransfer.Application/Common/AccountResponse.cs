using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record AccountResponse(Guid Id, Guid CustomerId, string AccountNumber, string Name, Currency Currency, decimal Balance, AccountStatus Status, DateTime CreatedAt);
