using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace FinancialTransfer.Persistence.Seeding;

// Creates the admin user (roles are seeded by migrations). Idempotent: safe to run on every startup.
public sealed class DatabaseSeeder(
    UserManager<AppUser> userManager,
    IConfiguration configuration,
    ILogger<DatabaseSeeder> logger)
{
    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        var email = configuration["Seed:AdminEmail"];
        var password = configuration["Seed:AdminPassword"];
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            logger.LogWarning("Seed:AdminEmail or Seed:AdminPassword is not configured; no admin user was seeded");
            return;
        }

        cancellationToken.ThrowIfCancellationRequested();
        if (await userManager.FindByEmailAsync(email) is not null)
        {
            return;
        }

        var admin = new AppUser
        {
            Id = Guid.CreateVersion7(),
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            MustChangePassword = false
        };
        EnsureSucceeded(await userManager.CreateAsync(admin, password), "admin user");
        EnsureSucceeded(await userManager.AddToRoleAsync(admin, RoleNames.Admin), "admin role assignment");
        logger.LogInformation("Seeded admin user {Email}", email);
    }

    private static void EnsureSucceeded(IdentityResult result, string what)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                $"Seeding {what} failed: {string.Join("; ", result.Errors.Select(e => e.Description))}");
        }
    }
}
