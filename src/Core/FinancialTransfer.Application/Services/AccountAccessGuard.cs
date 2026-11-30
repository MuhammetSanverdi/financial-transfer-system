using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Repositories;

namespace FinancialTransfer.Application.Services;

// Admin may access any account; a customer only its own.
public sealed class AccountAccessGuard(ICurrentUserService currentUser, IAccountRepository accounts)
{
    public async Task<bool> CanAccessAsync(Guid accountId, CancellationToken cancellationToken)
    {
        if (currentUser.IsAdmin)
        {
            return true;
        }

        var ownerId = await accounts.GetOwnerCustomerIdAsync(accountId, cancellationToken);
        return ownerId is not null && ownerId == currentUser.CustomerId;
    }
}
