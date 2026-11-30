using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Commands.Login;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Concrete.Identity;

namespace FinancialTransfer.Application.Services.Auth;

// Shared by login, refresh and change-password: issues an access + refresh token pair and builds the profile.
public sealed class AuthTokenIssuer(
    ITokenService tokenService,
    IRefreshTokenRepository refreshTokens,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider)
{
    public async Task<LoginCommandResponse> IssueAsync(AppUser user, string role, RefreshToken? replacing, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var accessToken = tokenService.CreateAccessToken(user, role);
        var refreshToken = tokenService.CreateRefreshToken();

        // Revoking the old token and storing the new one are saved together.
        replacing?.Revoke(now, refreshToken.TokenHash);
        await refreshTokens.AddAsync(RefreshToken.Issue(user.Id, refreshToken.TokenHash, refreshToken.ExpiresAt, now), cancellationToken);
        await unitOfWork.SaveAsync(cancellationToken);

        var profile = await GetProfileAsync(user, role, cancellationToken);
        return new LoginCommandResponse(accessToken.Token, accessToken.ExpiresAt, user.MustChangePassword, profile)
        {
            RefreshToken = refreshToken.Token,
            RefreshTokenExpiresAt = refreshToken.ExpiresAt
        };
    }

    public async Task<UserProfileResponse> GetProfileAsync(AppUser user, string role, CancellationToken cancellationToken)
    {
        var customer = user.CustomerId is { } customerId
            ? await unitOfWork.GetReadRepository<Customer>().GetByIdAsync(customerId, tracking: false, cancellationToken)
            : null;
        return new UserProfileResponse(user.Id, user.Email!, role, user.CustomerId, customer?.FullName);
    }
}
