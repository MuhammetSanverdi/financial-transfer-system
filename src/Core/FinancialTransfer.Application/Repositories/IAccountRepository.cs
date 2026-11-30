using FinancialTransfer.Application.Common;
using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.Application.Repositories;

public interface IAccountRepository
{
    /// <summary>
    /// Locks the rows with FOR NO KEY UPDATE in id order (a fixed order prevents deadlocks) and returns them tracked.
    /// Must run inside an explicit transaction. Pass distinct ids; callers compare the returned count with the requested ids.
    /// </summary>
    Task<IReadOnlyList<Account>> LockForUpdateAsync(IReadOnlyCollection<Guid> accountIds, CancellationToken cancellationToken);

    Task<Account?> GetByAccountNumberAsync(string accountNumber, CancellationToken cancellationToken);

    /// <summary>Untracked; maps each existing account number to its id. Unknown numbers are missing from the result.</summary>
    Task<IReadOnlyDictionary<string, Guid>> GetIdsByAccountNumbersAsync(IReadOnlyCollection<string> accountNumbers, CancellationToken cancellationToken);

    Task<Guid?> GetOwnerCustomerIdAsync(Guid accountId, CancellationToken cancellationToken);

    Task<AccountResponse?> GetResponseAsync(Guid accountId, CancellationToken cancellationToken);

    Task<IReadOnlyList<AccountResponse>> GetByCustomerAsync(Guid customerId, CancellationToken cancellationToken);

    Task<AccountLookupResponse?> LookupAsync(string accountNumber, CancellationToken cancellationToken);
}
