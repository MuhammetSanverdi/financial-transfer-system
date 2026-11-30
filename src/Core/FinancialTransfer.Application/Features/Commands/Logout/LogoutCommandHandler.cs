using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;

namespace FinancialTransfer.Application.Features.Commands.Logout;

// Idempotent: an unknown or already revoked token still logs out successfully.
public sealed class LogoutCommandHandler(
    ITokenService tokenService,
    IRefreshTokenRepository refreshTokens,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider) : ICommandHandler<LogoutCommandRequest, IResult>
{
    public async Task<IResult> HandleAsync(LogoutCommandRequest command, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(command.RefreshToken)
            && await refreshTokens.GetByHashAsync(tokenService.HashToken(command.RefreshToken), cancellationToken) is { } stored)
        {
            stored.Revoke(timeProvider.GetUtcNow().UtcDateTime, null);
            await unitOfWork.SaveAsync(cancellationToken);
        }

        return new SuccessResult();
    }
}
