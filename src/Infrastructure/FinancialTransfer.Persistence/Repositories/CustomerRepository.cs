using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories;

public sealed class CustomerRepository(FinancialTransferDbContext context) : ICustomerRepository
{
    public Task<bool> ExistsByIdentityNumberOrEmailAsync(string identityNumber, string email, Guid? excludeId, CancellationToken cancellationToken) =>
        context.Customers.AsNoTracking().AnyAsync(
            c => (c.IdentityNumber == identityNumber || c.Email.ToLower() == email.ToLower()) && (excludeId == null || c.Id != excludeId),
            cancellationToken);

    public async Task<PagedResponse<CustomerListItemResponse>> SearchAsync(string? search, int page, int pageSize, CancellationToken cancellationToken)
    {
        var query = context.Customers.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = EscapeLike(search.Trim()) + "%";
            query = query.Where(c =>
                EF.Functions.ILike(c.FirstName, pattern, LikeEscape) ||
                EF.Functions.ILike(c.LastName, pattern, LikeEscape) ||
                EF.Functions.ILike(c.Email, pattern, LikeEscape) ||
                EF.Functions.ILike(c.IdentityNumber, pattern, LikeEscape));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderBy(c => c.LastName).ThenBy(c => c.FirstName).ThenBy(c => c.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(c => new CustomerListItemResponse(c.Id, c.FirstName + " " + c.LastName, c.Email, c.PhoneNumber, c.Accounts.Count, c.CreatedAt))
            .ToListAsync(cancellationToken);
        return new PagedResponse<CustomerListItemResponse>(items, page, pageSize, totalCount);
    }

    public Task<CustomerResponse?> GetDetailAsync(Guid id, CancellationToken cancellationToken) =>
        context.Customers.AsNoTracking()
            .Where(c => c.Id == id)
            .Select(c => new CustomerResponse(c.Id, c.FirstName, c.LastName, c.IdentityNumber, c.Email, c.PhoneNumber, c.CreatedAt,
                c.Accounts.OrderBy(a => a.CreatedAt).ThenBy(a => a.Id)
                    .Select(a => new AccountResponse(a.Id, a.CustomerId, a.AccountNumber, a.Name, a.Currency, a.Balance, a.Status, a.CreatedAt))
                    .ToList()))
            .FirstOrDefaultAsync(cancellationToken);

    private const string LikeEscape = "\\";

    // User input must not act as a wildcard.
    private static string EscapeLike(string value) =>
        value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
