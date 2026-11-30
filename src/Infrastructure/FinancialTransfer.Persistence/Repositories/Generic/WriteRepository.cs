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
}
