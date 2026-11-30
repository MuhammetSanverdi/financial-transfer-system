using FinancialTransfer.Domain.Concrete.Identity;

namespace FinancialTransfer.Application.Repositories;

public interface IRefreshTokenRepository
{
    Task AddAsync(RefreshToken token, CancellationToken cancellationToken);

    Task<RefreshToken?> GetByHashAsync(string tokenHash, CancellationToken cancellationToken);

    // Atomic UPDATE ... WHERE revoked_at IS NULL; false when another request revoked it first.
    Task<bool> TryRevokeAsync(Guid id, string? replacedByTokenHash, DateTime now, CancellationToken cancellationToken);

    // Executes immediately (bulk UPDATE), not on the next SaveAsync.
    Task RevokeAllForUserAsync(Guid userId, DateTime now, CancellationToken cancellationToken);
}
