using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.AspNetCore.Identity;

namespace FinancialTransfer.Infrastructure.Identity;

// UserManager has no CancellationToken overloads; the token is checked before each call instead.
public sealed class IdentityService(UserManager<AppUser> userManager) : IIdentityService
{
    public async Task<IDataResult<Guid>> CreateUserAsync(string email, string password, string role, bool mustChangePassword,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = new AppUser
        {
            Id = Guid.CreateVersion7(),
            UserName = email,
            Email = email,
            MustChangePassword = mustChangePassword
        };

        var created = await userManager.CreateAsync(user, password);
        if (!created.Succeeded)
        {
            return created.Errors.Any(e => e.Code is nameof(IdentityErrorDescriber.DuplicateEmail) or nameof(IdentityErrorDescriber.DuplicateUserName))
                ? new ErrorDataResult<Guid>(ErrorType.Conflict, ResponseMessages.EmailAlreadyExists)
                : new ErrorDataResult<Guid>(ErrorType.Validation, ResponseMessages.ValidationFailed, ToErrors("password", created));
        }

        var roleAdded = await userManager.AddToRoleAsync(user, role);
        if (!roleAdded.Succeeded)
        {
            throw new InvalidOperationException($"Could not assign role '{role}': {string.Join("; ", roleAdded.Errors.Select(e => e.Description))}");
        }

        return new SuccessDataResult<Guid>(user.Id);
    }

    public async Task<AppUser?> ValidateCredentialsAsync(string email, string password, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByEmailAsync(email);
        if (user is null || await userManager.IsLockedOutAsync(user))
        {
            return null;
        }

        if (!await userManager.CheckPasswordAsync(user, password))
        {
            // Locks the account after Lockout.MaxFailedAccessAttempts failures.
            await userManager.AccessFailedAsync(user);
            return null;
        }

        await userManager.ResetAccessFailedCountAsync(user);
        return user;
    }

    public async Task<IResult> ChangePasswordAsync(Guid userId, string currentPassword, string newPassword, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
        {
            return new ErrorResult(ErrorType.NotFound, ResponseMessages.UserNotFound);
        }

        var changed = await userManager.ChangePasswordAsync(user, currentPassword, newPassword);
        if (!changed.Succeeded)
        {
            return changed.Errors.Any(e => e.Code == nameof(IdentityErrorDescriber.PasswordMismatch))
                ? new ErrorResult(ErrorType.Validation, ResponseMessages.ValidationFailed,
                    new Dictionary<string, string[]> { ["currentPassword"] = [ValidationMessages.CurrentPasswordInvalid] })
                : new ErrorResult(ErrorType.Validation, ResponseMessages.ValidationFailed, ToErrors("newPassword", changed));
        }

        user.MustChangePassword = false;
        await userManager.UpdateAsync(user);
        return new SuccessResult();
    }

    public async Task<(AppUser User, string Role)?> FindWithRoleAsync(Guid userId, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
        {
            return null;
        }

        // Each user has exactly one role (Admin or Customer).
        var roles = await userManager.GetRolesAsync(user);
        return roles.Count == 0 ? null : (user, roles[0]);
    }

    public async Task LinkCustomerAsync(Guid userId, Guid customerId, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByIdAsync(userId.ToString())
            ?? throw new InvalidOperationException($"User {userId} not found.");
        user.CustomerId = customerId;
        await userManager.UpdateAsync(user);
    }

    private static Dictionary<string, string[]> ToErrors(string field, IdentityResult result) =>
        new() { [field] = result.Errors.Select(e => e.Description).ToArray() };
}
