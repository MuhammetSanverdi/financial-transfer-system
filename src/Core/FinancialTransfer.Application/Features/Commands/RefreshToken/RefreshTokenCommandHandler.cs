using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.Login;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services.Auth;

namespace FinancialTransfer.Application.Features.Commands.RefreshToken;

public sealed class RefreshTokenCommandHandler(
    ITokenService tokenService,
    IRefreshTokenRepository refreshTokens,
    IIdentityService identityService,
    AuthTokenIssuer tokenIssuer,
    TimeProvider timeProvider) : ICommandHandler<RefreshTokenCommandRequest, IDataResult<LoginCommandResponse>>
{
    public async Task<IDataResult<LoginCommandResponse>> HandleAsync(RefreshTokenCommandRequest command, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(command.RefreshToken))
        {
            return Invalid();
        }

        var stored = await refreshTokens.GetByHashAsync(tokenService.HashToken(command.RefreshToken), cancellationToken);
        if (stored is null)
        {
            return Invalid();
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        if (stored.RevokedAt is not null)
        {
            // Only a rotated token presented again is evidence of replay; logged-out or bulk-revoked tokens just fail.
            if (stored.ReplacedByTokenHash is not null)
            {
                await refreshTokens.RevokeAllForUserAsync(stored.UserId, now, cancellationToken);
            }

            return Invalid();
        }

        if (!stored.IsActive(now) || await identityService.FindWithRoleAsync(stored.UserId, cancellationToken) is not { } userWithRole)
        {
            return Invalid();
        }

        // Compare-and-swap: only one parallel request can revoke the old token, the other gets 401.
        var newRefreshToken = tokenService.CreateRefreshToken();
        if (!await refreshTokens.TryRevokeAsync(stored.Id, newRefreshToken.TokenHash, now, cancellationToken))
        {
            return Invalid();
        }

        var response = await tokenIssuer.IssueAsync(userWithRole.User, userWithRole.Role, newRefreshToken, cancellationToken);
        return new SuccessDataResult<LoginCommandResponse>(response);
    }

    private static ErrorDataResult<LoginCommandResponse> Invalid() =>
        new(ErrorType.Unauthorized, ResponseMessages.InvalidRefreshToken);
}
