using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Queries.GetAccountStatement;

public sealed record AccountStatementResponse(Guid AccountId, string AccountNumber, Currency Currency, DateOnly From, DateOnly To,
    decimal OpeningBalance, decimal ClosingBalance, decimal TotalIn, decimal TotalOut, IReadOnlyList<StatementLineResponse> Lines);

public sealed record StatementLineResponse(DateTime CreatedAt, string TransactionNumber, TransactionType Type, EntryDirection Direction,
    decimal Amount, decimal BalanceAfter, string? Description);
