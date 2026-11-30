using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services.Auth;

namespace FinancialTransfer.Application.Features.Queries.GetCurrentUser;

public sealed class GetCurrentUserQueryHandler(
    ICurrentUserService currentUser,
    IIdentityService identityService,
    AuthTokenIssuer tokenIssuer) : IQueryHandler<GetCurrentUserQueryRequest, IDataResult<UserProfileResponse>>
{
    public async Task<IDataResult<UserProfileResponse>> HandleAsync(GetCurrentUserQueryRequest query, CancellationToken cancellationToken)
    {
        if (await identityService.FindWithRoleAsync(currentUser.UserId, cancellationToken) is not { } userWithRole)
        {
            return new ErrorDataResult<UserProfileResponse>(ErrorType.NotFound, ResponseMessages.UserNotFound);
        }

        var profile = await tokenIssuer.GetProfileAsync(userWithRole.User, userWithRole.Role, cancellationToken);
        return new SuccessDataResult<UserProfileResponse>(profile);
    }
}
