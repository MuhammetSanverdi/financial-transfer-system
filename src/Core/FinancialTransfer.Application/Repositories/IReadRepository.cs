namespace FinancialTransfer.Application.Repositories;

public interface IReadRepository<T> where T : class
{
    Task<T?> GetByIdAsync(Guid id, bool enableTracking = false, CancellationToken cancellationToken = default);
}
