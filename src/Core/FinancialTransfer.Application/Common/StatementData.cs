using FinancialTransfer.Application.Features.Queries.GetAccountStatement;

namespace FinancialTransfer.Application.Common;

public sealed record StatementData(decimal OpeningBalance, IReadOnlyList<StatementLineResponse> Lines);
