using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetAccountById;

public sealed record GetAccountByIdQueryRequest(Guid Id) : IQuery<IDataResult<AccountResponse>>;
