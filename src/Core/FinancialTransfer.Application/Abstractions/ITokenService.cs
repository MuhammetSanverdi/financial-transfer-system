using FinancialTransfer.Domain.Concrete.Identity;

namespace FinancialTransfer.Application.Abstractions;

public interface ITokenService
{
    AccessToken CreateAccessToken(AppUser user, string role);

    // The raw token goes only to the client; the database stores TokenHash.
    (string Token, string TokenHash, DateTime ExpiresAt) CreateRefreshToken();

    string HashToken(string token);
}
