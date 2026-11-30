using System.Linq.Expressions;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Query;

namespace FinancialTransfer.Persistence.Repositories.Generic;

public class ReadRepository<T>(FinancialTransferDbContext context) : IReadRepository<T> where T : class
{
    private DbSet<T> Table => context.Set<T>();

    public async Task<IList<T>> GetAllAsync(
        Expression<Func<T, bool>>? predicate = null,
        Func<IQueryable<T>, IIncludableQueryable<T, object>>? include = null,
        Func<IQueryable<T>, IOrderedQueryable<T>>? orderBy = null,
        bool enableTracking = false,
        CancellationToken cancellationToken = default)
    {
        var query = BuildQuery(predicate, include, enableTracking);
        if (orderBy is not null) query = orderBy(query);
        return await query.ToListAsync(cancellationToken);
    }

    public async Task<(IList<T> Items, int TotalCount)> GetAllByPagingAsync(
        Expression<Func<T, bool>>? predicate = null,
        Func<IQueryable<T>, IIncludableQueryable<T, object>>? include = null,
        Func<IQueryable<T>, IOrderedQueryable<T>>? orderBy = null,
        bool enableTracking = false,
        int currentPage = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var query = BuildQuery(predicate, include, enableTracking);
        var totalCount = await query.CountAsync(cancellationToken);
        if (orderBy is not null) query = orderBy(query);

        var items = await query
            .Skip((currentPage - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);
        return (items, totalCount);
    }

    public async Task<T?> GetAsync(
        Expression<Func<T, bool>> predicate,
        Func<IQueryable<T>, IIncludableQueryable<T, object>>? include = null,
        bool enableTracking = false,
        CancellationToken cancellationToken = default)
    {
        return await BuildQuery(predicate, include, enableTracking).FirstOrDefaultAsync(cancellationToken);
    }

    public IQueryable<T> Find(Expression<Func<T, bool>> predicate, bool enableTracking = false)
    {
        return BuildQuery(predicate, null, enableTracking);
    }

    public Task<int> CountAsync(Expression<Func<T, bool>>? predicate = null, CancellationToken cancellationToken = default)
    {
        return predicate is null
            ? Table.CountAsync(cancellationToken)
            : Table.CountAsync(predicate, cancellationToken);
    }

    public async Task<T?> GetByIdAsync(Guid id, bool enableTracking = false, CancellationToken cancellationToken = default)
    {
        if (enableTracking)
            return await Table.FindAsync([id], cancellationToken);

        return await Table.AsNoTracking().FirstOrDefaultAsync(e => EF.Property<Guid>(e, "Id") == id, cancellationToken);
    }

    private IQueryable<T> BuildQuery(
        Expression<Func<T, bool>>? predicate,
        Func<IQueryable<T>, IIncludableQueryable<T, object>>? include,
        bool enableTracking)
    {
        IQueryable<T> query = Table;
        if (!enableTracking) query = query.AsNoTracking();
        if (include is not null) query = include(query);
        if (predicate is not null) query = query.Where(predicate);
        return query;
    }
}
