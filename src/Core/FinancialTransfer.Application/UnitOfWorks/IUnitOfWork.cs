using FinancialTransfer.Application.Repositories;

namespace FinancialTransfer.Application.UnitOfWorks;

public interface IUnitOfWork
{
    IReadRepository<T> GetReadRepository<T>() where T : class;
    IWriteRepository<T> GetWriteRepository<T>() where T : class;
    Task<int> SaveAsync(CancellationToken cancellationToken);
    Task<IUnitOfWorkTransaction> BeginTransactionAsync(CancellationToken cancellationToken);
    bool HasActiveTransaction { get; }
}
