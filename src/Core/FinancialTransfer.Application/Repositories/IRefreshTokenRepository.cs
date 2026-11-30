using FinancialTransfer.Domain.Concrete.Identity;

namespace FinancialTransfer.Application.Repositories;

public interface IRefreshTokenRepository
{
    Task AddAsync(RefreshToken token, CancellationToken cancellationToken);

    // Tracked, so a rotation can revoke it and save in one unit of work.
    Task<RefreshToken?> GetByHashAsync(string tokenHash, CancellationToken cancellationToken);

    // Executes immediately (bulk UPDATE), not on the next SaveAsync.
    Task RevokeAllForUserAsync(Guid userId, DateTime now, CancellationToken cancellationToken);
}
