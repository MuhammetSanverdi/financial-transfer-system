using FinancialTransfer.Domain.Common;

namespace FinancialTransfer.Domain.Concrete.Identity;

public class RefreshToken : ImmutableEntity
{
    public Guid UserId { get; private set; }
    public string TokenHash { get; private set; } = string.Empty;
    public DateTime ExpiresAt { get; private set; }
    public DateTime? RevokedAt { get; private set; }
    public string? ReplacedByTokenHash { get; private set; }

    protected RefreshToken() { }

    public static RefreshToken Issue(Guid userId, string tokenHash, DateTime expiresAt, DateTime now) =>
        new() { UserId = userId, TokenHash = tokenHash, ExpiresAt = expiresAt, CreatedAt = now };

    public bool IsActive(DateTime now) => RevokedAt is null && ExpiresAt > now;

    public void Revoke(DateTime now, string? replacedByTokenHash)
    {
        if (RevokedAt is not null) return;

        RevokedAt = now;
        ReplacedByTokenHash = replacedByTokenHash;
    }
}
