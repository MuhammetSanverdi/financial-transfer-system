using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories.Generic;

public class ReadRepository<T>(FinancialTransferDbContext context) : IReadRepository<T> where T : class
{
    private DbSet<T> Table => context.Set<T>();

    public async Task<T?> GetByIdAsync(Guid id, bool enableTracking = false, CancellationToken cancellationToken = default)
    {
        if (enableTracking)
            return await Table.FindAsync([id], cancellationToken);

        return await Table.AsNoTracking().FirstOrDefaultAsync(e => EF.Property<Guid>(e, "Id") == id, cancellationToken);
    }
}
