using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetMyAccounts;

public sealed record GetMyAccountsQueryRequest : IQuery<IDataResult<IReadOnlyList<AccountResponse>>>;
