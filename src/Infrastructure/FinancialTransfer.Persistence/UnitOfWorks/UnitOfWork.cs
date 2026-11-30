using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Persistence.Context;
using FinancialTransfer.Persistence.Repositories.Generic;

namespace FinancialTransfer.Persistence.UnitOfWorks;

public sealed class UnitOfWork(FinancialTransferDbContext context) : IUnitOfWork
{
    public bool HasActiveTransaction => context.Database.CurrentTransaction is not null;

    public IReadRepository<T> GetReadRepository<T>() where T : class => new ReadRepository<T>(context);

    public IWriteRepository<T> GetWriteRepository<T>() where T : class => new WriteRepository<T>(context);

    public Task<int> SaveAsync(CancellationToken cancellationToken) => context.SaveChangesAsync(cancellationToken);

    public async Task<IUnitOfWorkTransaction> BeginTransactionAsync(CancellationToken cancellationToken)
    {
        var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        return new UnitOfWorkTransaction(transaction);
    }
}
