using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Concrete.Identity;

namespace FinancialTransfer.Application.Abstractions;

public interface IIdentityService
{
    Task<IDataResult<Guid>> CreateUserAsync(string email, string password, string role, bool mustChangePassword, CancellationToken cancellationToken);

    // Returns null for an unknown email, a wrong password or a locked-out account.
    Task<AppUser?> ValidateCredentialsAsync(string email, string password, CancellationToken cancellationToken);

    Task<IResult> ChangePasswordAsync(Guid userId, string currentPassword, string newPassword, CancellationToken cancellationToken);

    Task<(AppUser User, string Role)?> FindWithRoleAsync(Guid userId, CancellationToken cancellationToken);

    // Keeps the login email in sync; Conflict when another user already has it.
    Task<IResult> UpdateEmailAsync(Guid userId, string email, CancellationToken cancellationToken);

    Task LinkCustomerAsync(Guid userId, Guid customerId, CancellationToken cancellationToken);
}
