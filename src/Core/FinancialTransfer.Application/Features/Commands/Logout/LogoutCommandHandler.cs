using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.Logout;

// Idempotent: an unknown or already revoked token still logs out successfully.
public sealed class LogoutCommandHandler(
    ITokenService tokenService,
    IRefreshTokenRepository refreshTokens,
    TimeProvider timeProvider) : ICommandHandler<LogoutCommandRequest, IResult>
{
    public async Task<IResult> HandleAsync(LogoutCommandRequest command, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(command.RefreshToken)
            && await refreshTokens.GetByHashAsync(tokenService.HashToken(command.RefreshToken), cancellationToken) is { } stored)
        {
            await refreshTokens.TryRevokeAsync(stored.Id, null, timeProvider.GetUtcNow().UtcDateTime, cancellationToken);
        }

        return new SuccessResult();
    }
}
