using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.Login;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services.Auth;

namespace FinancialTransfer.Application.Features.Commands.ChangePassword;

public sealed class ChangePasswordCommandHandler(
    ICurrentUserService currentUser,
    IIdentityService identityService,
    IRefreshTokenRepository refreshTokens,
    AuthTokenIssuer tokenIssuer,
    TimeProvider timeProvider) : ICommandHandler<ChangePasswordCommandRequest, IDataResult<LoginCommandResponse>>
{
    public async Task<IDataResult<LoginCommandResponse>> HandleAsync(ChangePasswordCommandRequest command, CancellationToken cancellationToken)
    {
        var userId = currentUser.UserId;
        var changed = await identityService.ChangePasswordAsync(userId, command.CurrentPassword, command.NewPassword, cancellationToken);
        if (!changed.IsSuccess)
        {
            return ResultFactory.Failure<IDataResult<LoginCommandResponse>>(changed.ErrorType, changed.Message!, changed.Errors);
        }

        if (await identityService.FindWithRoleAsync(userId, cancellationToken) is not { } userWithRole)
        {
            return new ErrorDataResult<LoginCommandResponse>(ErrorType.NotFound, ResponseMessages.UserNotFound);
        }

        // Sessions opened with the old password end; the caller gets fresh tokens without pwd_change.
        await refreshTokens.RevokeAllForUserAsync(userId, timeProvider.GetUtcNow().UtcDateTime, cancellationToken);
        var response = await tokenIssuer.IssueAsync(userWithRole.User, userWithRole.Role, null, cancellationToken);
        return new SuccessDataResult<LoginCommandResponse>(response);
    }
}
