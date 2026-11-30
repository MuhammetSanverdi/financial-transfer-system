using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.LookupAccount;

public sealed record LookupAccountQueryRequest(string AccountNumber) : IQuery<IDataResult<AccountLookupResponse>>;
