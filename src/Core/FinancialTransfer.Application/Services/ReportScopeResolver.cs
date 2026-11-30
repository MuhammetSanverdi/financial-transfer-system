using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Repositories;

namespace FinancialTransfer.Application.Services;

// Customer: always own data; Admin: as requested. Null means the account is not visible (404).
public sealed class ReportScopeResolver(ICurrentUserService currentUser, IAccountRepository accounts)
{
    public async Task<ReportScope?> ResolveAsync(Guid? accountId, Guid? customerId, CancellationToken cancellationToken)
    {
        if (currentUser.IsAdmin)
        {
            return new ReportScope(accountId, customerId);
        }

        if (currentUser.CustomerId is not { } ownCustomerId)
        {
            return null;
        }

        if (accountId is { } id && await accounts.GetOwnerCustomerIdAsync(id, cancellationToken) != ownCustomerId)
        {
            return null;
        }

        return new ReportScope(accountId, ownCustomerId);
    }
}
