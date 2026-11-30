using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetAccountStatement;

public sealed record GetAccountStatementQueryRequest(Guid AccountId, DateOnly From, DateOnly To) : IQuery<IDataResult<AccountStatementResponse>>;
