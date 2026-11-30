using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Domain.Services;
using FinancialTransfer.Persistence.Context;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Persistence.Repositories;

public sealed class AccountRepository(FinancialTransferDbContext context) : IAccountRepository
{
    public async Task<IReadOnlyList<Account>> LockForUpdateAsync(IReadOnlyCollection<Guid> accountIds, CancellationToken cancellationToken)
    {
        var ids = accountIds.ToArray();
        // xmin is a system column that SELECT * omits, but the row-version token needs it.
        // NO KEY UPDATE: FOR UPDATE would conflict with the KEY SHARE locks that FK inserts referencing the account take.
        return await context.Accounts
            .FromSql($"SELECT *, xmin FROM accounts WHERE id = ANY({ids}) ORDER BY id FOR NO KEY UPDATE")
            .ToListAsync(cancellationToken);
    }

    public Task<Account?> GetByAccountNumberAsync(string accountNumber, CancellationToken cancellationToken) =>
        context.Accounts.AsNoTracking().FirstOrDefaultAsync(a => a.AccountNumber == accountNumber, cancellationToken);

    public async Task<IReadOnlyDictionary<string, Guid>> GetIdsByAccountNumbersAsync(IReadOnlyCollection<string> accountNumbers,
        CancellationToken cancellationToken) =>
        await context.Accounts.AsNoTracking()
            .Where(a => accountNumbers.Contains(a.AccountNumber))
            .ToDictionaryAsync(a => a.AccountNumber, a => a.Id, cancellationToken);

    public async Task<Guid?> GetOwnerCustomerIdAsync(Guid accountId, CancellationToken cancellationToken) =>
        await context.Accounts.AsNoTracking()
            .Where(a => a.Id == accountId)
            .Select(a => (Guid?)a.CustomerId)
            .FirstOrDefaultAsync(cancellationToken);

    public Task<AccountResponse?> GetResponseAsync(Guid accountId, CancellationToken cancellationToken) =>
        context.Accounts.AsNoTracking()
            .Where(a => a.Id == accountId)
            .Select(a => new AccountResponse(a.Id, a.CustomerId, a.AccountNumber, a.Name, a.Currency, a.Balance, a.Status, a.CreatedAt))
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<AccountResponse>> GetByCustomerAsync(Guid customerId, CancellationToken cancellationToken) =>
        await context.Accounts.AsNoTracking()
            .Where(a => a.CustomerId == customerId)
            .OrderBy(a => a.CreatedAt).ThenBy(a => a.Id)
            .Select(a => new AccountResponse(a.Id, a.CustomerId, a.AccountNumber, a.Name, a.Currency, a.Balance, a.Status, a.CreatedAt))
            .ToListAsync(cancellationToken);

    public async Task<AccountLookupResponse?> LookupAsync(string accountNumber, CancellationToken cancellationToken)
    {
        var row = await context.Accounts.AsNoTracking()
            .Where(a => a.AccountNumber == accountNumber)
            .Select(a => new { a.AccountNumber, a.Customer.FirstName, a.Customer.LastName, a.Currency, a.Status })
            .FirstOrDefaultAsync(cancellationToken);

        // Masking runs in memory; only the masked name leaves this method.
        return row is null
            ? null
            : new AccountLookupResponse(row.AccountNumber, NameMasker.Mask(row.FirstName, row.LastName), row.Currency, row.Status == AccountStatus.Active);
    }
}
