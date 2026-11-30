using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;
using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace FinancialTransfer.Infrastructure.TokenService;

public sealed class JWTTokenService(IOptions<TokenSettings> options, TimeProvider timeProvider) : ITokenService
{
    private static readonly JsonWebTokenHandler TokenHandler = new();

    private readonly TokenSettings _settings = options.Value;

    public static SymmetricSecurityKey CreateSigningKey(TokenSettings settings) =>
        new(Encoding.UTF8.GetBytes(settings.SigningKey));

    public AccessToken CreateAccessToken(AppUser user, string role)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var expiresAt = now.AddMinutes(_settings.AccessTokenMinutes);

        var claims = new Dictionary<string, object>
        {
            [AuthClaimTypes.Subject] = user.Id.ToString(),
            [AuthClaimTypes.Email] = user.Email ?? string.Empty,
            [AuthClaimTypes.Role] = role,
            [JwtRegisteredClaimNames.Jti] = Guid.NewGuid().ToString()
        };
        if (user.CustomerId is { } customerId)
        {
            claims[AuthClaimTypes.CustomerId] = customerId.ToString();
        }
        if (user.MustChangePassword)
        {
            claims[AuthClaimTypes.PasswordChangeRequired] = "true";
        }

        var descriptor = new SecurityTokenDescriptor
        {
            Issuer = _settings.Issuer,
            Audience = _settings.Audience,
            Claims = claims,
            IssuedAt = now,
            NotBefore = now,
            Expires = expiresAt,
            SigningCredentials = new SigningCredentials(CreateSigningKey(_settings), SecurityAlgorithms.HmacSha256)
        };

        return new AccessToken(TokenHandler.CreateToken(descriptor), expiresAt);
    }

    public (string Token, string TokenHash, DateTime ExpiresAt) CreateRefreshToken()
    {
        // 512 bits from a CSPRNG: unguessable, so a fast hash (no salt/stretching) is enough for storage.
        var token = Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(64));
        var expiresAt = timeProvider.GetUtcNow().UtcDateTime.AddDays(_settings.RefreshTokenDays);
        return (token, HashToken(token), expiresAt);
    }

    public string HashToken(string token) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
