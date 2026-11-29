using FinancialTransfer.Domain.Concrete.Identity;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class RefreshTokenTests
{
    private static readonly DateTime Now = new(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void RefreshTokenIsActive_NotRevokedBeforeExpiry_ReturnsTrue()
    {
        RefreshToken.Issue(Guid.NewGuid(), "h", Now.AddDays(1), Now).IsActive(Now).ShouldBeTrue();
    }

    [Fact]
    public void RefreshTokenIsActive_AtOrAfterExpiry_ReturnsFalse()
    {
        var token = RefreshToken.Issue(Guid.NewGuid(), "h", Now.AddDays(1), Now);

        token.IsActive(Now.AddDays(1)).ShouldBeFalse();
        token.IsActive(Now.AddDays(2)).ShouldBeFalse();
    }

    [Fact]
    public void RefreshTokenRevoke_CalledTwice_KeepsFirstValues()
    {
        var now = new DateTime(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc);
        var token = RefreshToken.Issue(Guid.NewGuid(), "h", now.AddDays(1), now);

        token.Revoke(now.AddMinutes(1), "first");
        token.Revoke(now.AddMinutes(2), "second");

        token.RevokedAt.ShouldBe(now.AddMinutes(1));
        token.ReplacedByTokenHash.ShouldBe("first");
        token.IsActive(now).ShouldBeFalse();
    }
}
