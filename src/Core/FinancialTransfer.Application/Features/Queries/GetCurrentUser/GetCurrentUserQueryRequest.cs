using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetCurrentUser;

public sealed record GetCurrentUserQueryRequest : IQuery<IDataResult<UserProfileResponse>>;
