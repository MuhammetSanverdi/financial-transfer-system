using FinancialTransfer.Application.UnitOfWorks;
using Microsoft.EntityFrameworkCore.Storage;

namespace FinancialTransfer.Persistence.UnitOfWorks;

public sealed class UnitOfWorkTransaction(IDbContextTransaction transaction) : IUnitOfWorkTransaction
{
    public Task CommitAsync(CancellationToken cancellationToken) => transaction.CommitAsync(cancellationToken);

    public Task RollbackAsync(CancellationToken cancellationToken) => transaction.RollbackAsync(cancellationToken);

    public ValueTask DisposeAsync() => transaction.DisposeAsync();
}
