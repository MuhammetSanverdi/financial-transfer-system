using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories.Generic;

public class WriteRepository<T>(FinancialTransferDbContext context) : IWriteRepository<T> where T : class
{
    private DbSet<T> Table => context.Set<T>();

    public async Task AddAsync(T entity, CancellationToken cancellationToken = default)
    {
        await Table.AddAsync(entity, cancellationToken);
    }

    public async Task AddRangeAsync(IList<T> entities, CancellationToken cancellationToken = default)
    {
        await Table.AddRangeAsync(entities, cancellationToken);
    }

    public Task<T> UpdateAsync(T entity, CancellationToken cancellationToken = default)
    {
        Table.Update(entity);
        return Task.FromResult(entity);
    }

    public Task RemoveAsync(T entity, CancellationToken cancellationToken = default)
    {
        Table.Remove(entity);
        return Task.CompletedTask;
    }
}
