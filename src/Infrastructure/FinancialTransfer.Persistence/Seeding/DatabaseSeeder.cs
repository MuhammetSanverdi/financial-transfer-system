using FinancialTransfer.Application.Features.Commands.CreateAccount;
using FinancialTransfer.Application.Features.Commands.CreateCustomer;
using FinancialTransfer.Application.Services.MoneyMovement;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete.Identity;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.Persistence.Context;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace FinancialTransfer.Persistence.Seeding;

// Creates the admin user (roles are seeded by migrations) and optional demo data. Idempotent: safe to run on every startup.
public sealed class DatabaseSeeder(
    UserManager<AppUser> userManager,
    FinancialTransferDbContext dbContext,
    IUnitOfWork unitOfWork,
    IServiceProvider serviceProvider,
    TimeProvider timeProvider,
    IConfiguration configuration,
    ILogger<DatabaseSeeder> logger)
{
    public const string DemoPassword = "Demo123!";
    private const int DemoCustomerCount = 5;
    private const int DemoHistoryDays = 60;
    private const int DemoMovementsPerCustomer = 28;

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

    // Customers and accounts go through the normal handlers and every movement through MoneyMovementProcessor,
    // so balances, ledger and daily summaries stay consistent. A backdated clock spreads them over the last 60 days.
    public async Task SeedDemoDataAsync(CancellationToken cancellationToken)
    {
        if (await dbContext.Customers.AnyAsync(cancellationToken))
        {
            return;
        }

        var start = timeProvider.GetUtcNow().UtcDateTime.Date.AddDays(-DemoHistoryDays).AddHours(6);
        var clock = new SeedClock();
        var customers = new List<DemoCustomer>(DemoCustomerCount);
        for (var i = 1; i <= DemoCustomerCount; i++)
        {
            clock.UtcNow = start.AddMinutes(i);
            customers.Add(await CreateDemoCustomerAsync(i, clock, cancellationToken));
        }

        var processor = ActivatorUtilities.CreateInstance<MoneyMovementProcessor>(serviceProvider, clock);
        // Fixed seed: every demo database has the same history.
        var random = new Random(42);
        var movements = new List<(DateTime At, MoneyMovementRequest Request)>();
        foreach (var (customer, index) in customers.Select((c, i) => (c, i)))
        {
            movements.Add((start.AddMinutes(30 + index), Deposit(customer, customer.TryAccountId, 20_000m, "Opening deposit")));
            movements.Add((start.AddMinutes(40 + index), Deposit(customer, customer.ForeignAccountId, 3_000m, "Opening deposit")));

            var tryPeer = customers[(index + 1) % customers.Count];
            var foreignPeer = customers.Skip(index + 1).Concat(customers.Take(index))
                .First(c => c.ForeignCurrency == customer.ForeignCurrency);
            for (var k = 0; k < DemoMovementsPerCustomer; k++)
            {
                // Distinct hour per customer, so all timestamps are unique and ordered.
                var at = start.AddDays(2 + 2 * k).AddHours(1 + index).AddMinutes(random.Next(60));
                movements.Add((at, (k % 7) switch
                {
                    0 => Deposit(customer, customer.TryAccountId, Amount(random, 500, 3_000), "Salary"),
                    1 => Withdraw(customer, customer.TryAccountId, Amount(random, 50, 800), "ATM withdrawal"),
                    2 => Transfer(customer, customer.TryAccountId, tryPeer.TryAccountId, Amount(random, 100, 1_500), "Rent share"),
                    3 => Deposit(customer, customer.ForeignAccountId, Amount(random, 50, 500), "Savings"),
                    4 => Transfer(customer, customer.ForeignAccountId, foreignPeer.ForeignAccountId, Amount(random, 10, 200), "Gift"),
                    5 => Transfer(customer, customer.TryAccountId, tryPeer.TryAccountId, Amount(random, 50, 600), "Dinner split"),
                    _ => Withdraw(customer, customer.ForeignAccountId, Amount(random, 10, 100), "Travel cash")
                }));
            }
        }

        foreach (var (at, request) in movements.OrderBy(m => m.At))
        {
            clock.UtcNow = at;
            var result = await processor.ExecuteAsync(request, cancellationToken);
            // Every demo movement is meant to succeed; fail loudly instead of leaving a history with gaps.
            if (!result.IsSuccess)
            {
                throw new InvalidOperationException(
                    $"Seeding demo {request.Type} at {at:O} failed: {result.Message}. Reset the database (docker compose down -v) and retry.");
            }

            dbContext.ChangeTracker.Clear();
        }

        logger.LogInformation("Seeded {CustomerCount} demo customers with {MovementCount} movements", customers.Count, movements.Count);
    }

    private async Task<DemoCustomer> CreateDemoCustomerAsync(int number, SeedClock clock, CancellationToken cancellationToken)
    {
        var email = $"demo{number}@financialtransfer.local";
        var foreignCurrency = number % 2 == 1 ? Currency.USD : Currency.EUR;

        await using var transaction = await unitOfWork.BeginTransactionAsync(cancellationToken);
        var customer = EnsureSucceeded(await ActivatorUtilities.CreateInstance<CreateCustomerCommandHandler>(serviceProvider, clock)
            .HandleAsync(new CreateCustomerCommandRequest("Demo", $"Customer {number}", $"1000000000{number}", email,
                $"+90555000000{number}", DemoPassword), cancellationToken), "demo customer");

        var accountHandler = ActivatorUtilities.CreateInstance<CreateAccountCommandHandler>(serviceProvider, clock);
        var tryAccount = EnsureSucceeded(await accountHandler.HandleAsync(
            new CreateAccountCommandRequest("Main TRY", Currency.TRY) { CustomerId = customer.Id }, cancellationToken), "demo account");
        var foreignAccount = EnsureSucceeded(await accountHandler.HandleAsync(
            new CreateAccountCommandRequest($"{foreignCurrency} Savings", foreignCurrency) { CustomerId = customer.Id }, cancellationToken), "demo account");

        // Demo users sign in with the published password, so the forced change is skipped.
        var user = await userManager.FindByEmailAsync(email)
            ?? throw new InvalidOperationException($"Demo user {email} was not created.");
        user.MustChangePassword = false;
        EnsureSucceeded(await userManager.UpdateAsync(user), "demo user update");

        await transaction.CommitAsync(cancellationToken);
        dbContext.ChangeTracker.Clear();
        return new DemoCustomer(user.Id, tryAccount.Id, foreignAccount.Id, foreignCurrency);
    }

    private static MoneyMovementRequest Deposit(DemoCustomer customer, Guid accountId, decimal amount, string description) =>
        new(TransactionType.Deposit, customer.UserId, null, accountId, amount, description, Guid.NewGuid().ToString());

    private static MoneyMovementRequest Withdraw(DemoCustomer customer, Guid accountId, decimal amount, string description) =>
        new(TransactionType.Withdrawal, customer.UserId, accountId, null, amount, description, Guid.NewGuid().ToString());

    private static MoneyMovementRequest Transfer(DemoCustomer customer, Guid sourceId, Guid targetId, decimal amount, string description) =>
        new(TransactionType.Transfer, customer.UserId, sourceId, targetId, amount, description, Guid.NewGuid().ToString());

    private static decimal Amount(Random random, int min, int max) => random.Next(min, max) + random.Next(100) / 100m;

    private static T EnsureSucceeded<T>(Application.Results.IDataResult<T> result, string what) =>
        result.IsSuccess && result.Data is not null ? result.Data : throw new InvalidOperationException($"Seeding {what} failed: {result.Message}");

    private static void EnsureSucceeded(IdentityResult result, string what)
    {
        if (!result.Succeeded)
        {
            throw new InvalidOperationException(
                $"Seeding {what} failed: {string.Join("; ", result.Errors.Select(e => e.Description))}");
        }
    }

    private sealed record DemoCustomer(Guid UserId, Guid TryAccountId, Guid ForeignAccountId, Currency ForeignCurrency);

    // Backdated clock for the demo history; the seeder sets it before each step.
    private sealed class SeedClock : TimeProvider
    {
        public DateTime UtcNow { get; set; }

        public override DateTimeOffset GetUtcNow() => new(UtcNow, TimeSpan.Zero);
    }
}
