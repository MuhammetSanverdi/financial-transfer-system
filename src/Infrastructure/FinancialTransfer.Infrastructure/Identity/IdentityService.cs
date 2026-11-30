using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;

namespace FinancialTransfer.Infrastructure.Identity;

// UserManager has no CancellationToken overloads; the token is checked before each call instead.
public sealed class IdentityService(UserManager<AppUser> userManager, ILogger<IdentityService> logger) : IIdentityService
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
            // Locks the account after Lockout.MaxFailedAccessAttempts failures; the login fails either way.
            var counted = await userManager.AccessFailedAsync(user);
            if (!counted.Succeeded)
            {
                LogFailure(nameof(userManager.AccessFailedAsync), user.Id, counted);
            }

            return null;
        }

        // The password was correct, so a failed counter reset does not block the login.
        var reset = await userManager.ResetAccessFailedCountAsync(user);
        if (!reset.Succeeded)
        {
            LogFailure(nameof(userManager.ResetAccessFailedCountAsync), user.Id, reset);
        }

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

        // Throwing rolls back the password change too: Identity shares the command's DbContext transaction.
        user.MustChangePassword = false;
        EnsureSucceeded(await userManager.UpdateAsync(user), nameof(userManager.UpdateAsync), user.Id);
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

    public async Task<IResult> UpdateEmailAsync(Guid userId, string email, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
        {
            return new ErrorResult(ErrorType.NotFound, ResponseMessages.UserNotFound);
        }

        var existing = await userManager.FindByEmailAsync(email);
        if (existing is not null && existing.Id != userId)
        {
            return new ErrorResult(ErrorType.Conflict, ResponseMessages.CustomerAlreadyExists);
        }

        // UserName is the email, so both change together (Identity normalizes them on update).
        user.Email = email;
        user.UserName = email;
        EnsureSucceeded(await userManager.UpdateAsync(user), nameof(userManager.UpdateAsync), user.Id);
        return new SuccessResult();
    }

    public async Task LinkCustomerAsync(Guid userId, Guid customerId, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var user = await userManager.FindByIdAsync(userId.ToString())
            ?? throw new InvalidOperationException($"User {userId} not found.");
        user.CustomerId = customerId;
        EnsureSucceeded(await userManager.UpdateAsync(user), nameof(userManager.UpdateAsync), user.Id);
    }

    private void EnsureSucceeded(IdentityResult result, string operation, Guid userId)
    {
        if (result.Succeeded) return;

        LogFailure(operation, userId, result);
        throw new InvalidOperationException($"{operation} failed for user {userId}.");
    }

    private void LogFailure(string operation, Guid userId, IdentityResult result) =>
        logger.LogError("{Operation} failed for user {UserId}: {Errors}",
            operation, userId, string.Join("; ", result.Errors.Select(e => e.Code)));

    private static Dictionary<string, string[]> ToErrors(string field, IdentityResult result) =>
        new() { [field] = result.Errors.Select(e => e.Description).ToArray() };
}
