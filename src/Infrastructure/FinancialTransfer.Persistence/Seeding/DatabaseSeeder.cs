using FinancialTransfer.Application.Features.Commands.ChangeAccountStatus;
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
        var statusHandler = ActivatorUtilities.CreateInstance<ChangeAccountStatusCommandHandler>(serviceProvider, clock);
        // Fixed seed: every demo database has the same history.
        var random = new Random(42);
        var steps = new List<(DateTime At, Func<Task> Run)>();
        void Move(DateTime at, MoneyMovementRequest request, TransactionFailureReason? expected = null) =>
            steps.Add((at, () => RunMovementAsync(processor, request, expected, at, cancellationToken)));

        foreach (var (customer, index) in customers.Select((c, i) => (c, i)))
        {
            Move(start.AddMinutes(30 + index), Deposit(customer, customer.TryAccountId, 20_000m, "Opening deposit"));
            Move(start.AddMinutes(40 + index), Deposit(customer, customer.ForeignAccountId, 3_000m, "Opening deposit"));

            var tryPeer = customers[(index + 1) % customers.Count];
            var foreignPeer = customers.Skip(index + 1).Concat(customers.Take(index))
                .First(c => c.ForeignCurrency == customer.ForeignCurrency);
            for (var k = 0; k < DemoMovementsPerCustomer; k++)
            {
                // Distinct hour per customer, so all timestamps are unique and ordered.
                var at = start.AddDays(2 + 2 * k).AddHours(1 + index).AddMinutes(random.Next(60));
                Move(at, (k % 7) switch
                {
                    0 => Deposit(customer, customer.TryAccountId, Amount(random, 500, 3_000), "Salary"),
                    1 => Withdraw(customer, customer.TryAccountId, Amount(random, 50, 800), "ATM withdrawal"),
                    2 => Transfer(customer, customer.TryAccountId, tryPeer.TryAccountId, Amount(random, 100, 1_500), "Rent share"),
                    3 => Deposit(customer, customer.ForeignAccountId, Amount(random, 50, 500), "Savings"),
                    4 => Transfer(customer, customer.ForeignAccountId, foreignPeer.ForeignAccountId, Amount(random, 10, 200), "Gift"),
                    5 => Transfer(customer, customer.TryAccountId, tryPeer.TryAccountId, Amount(random, 50, 600), "Dinner split"),
                    _ => Withdraw(customer, customer.ForeignAccountId, Amount(random, 10, 100), "Travel cash")
                });
            }
        }

        // Edge cases for the screens and reports. From 16:00 on, so they never share a timestamp with the movements above.
        var (c1, c2, c3, c4, c5) = (customers[0], customers[1], customers[2], customers[3], customers[4]);
        var oldAccountId = c3.OldAccountId ?? throw new InvalidOperationException("Demo customer 3 has no old account.");
        var edge = start.AddHours(10);
        Move(edge.AddDays(1), Deposit(c3, oldAccountId, 2_500m, "Opening deposit"));
        Move(edge.AddDays(5), Transfer(c1, c1.TryAccountId, oldAccountId, 300m, "Loan repayment"));
        steps.Add((edge.AddDays(20), () => DeactivateAsync(statusHandler, oldAccountId, cancellationToken)));
        Move(edge.AddDays(24), Transfer(c2, c2.TryAccountId, oldAccountId, 250m, "Rent share"), TransactionFailureReason.AccountPassive);
        Move(edge.AddDays(15), Withdraw(c4, c4.ForeignAccountId, 50_000m, "Car payment"), TransactionFailureReason.InsufficientFunds);
        Move(edge.AddDays(33), Transfer(c5, c5.TryAccountId, c1.ForeignAccountId, 100m, "Gift"), TransactionFailureReason.CurrencyMismatch);
        steps.Add((edge.AddDays(40), () => RunBatchAsync(processor, c1, c1.TryAccountId,
            [(c2.TryAccountId, 750m), (c3.TryAccountId, 500m), (c4.TryAccountId, 400m)], "Team dinner", expectSuccess: true, cancellationToken)));
        steps.Add((edge.AddDays(46), () => RunBatchAsync(processor, c5, c5.TryAccountId,
            [(c1.TryAccountId, 400_000m), (c2.TryAccountId, 400_000m)], "Supplier payments", expectSuccess: false, cancellationToken)));

        foreach (var (at, run) in steps.OrderBy(s => s.At))
        {
            clock.UtcNow = at;
            await run();
            dbContext.ChangeTracker.Clear();
        }

        logger.LogInformation("Seeded {CustomerCount} demo customers with {StepCount} steps", customers.Count, steps.Count);
    }

    // Every demo step has a planned outcome; anything else fails loudly instead of leaving a history with gaps.
    private static async Task RunMovementAsync(MoneyMovementProcessor processor, MoneyMovementRequest request,
        TransactionFailureReason? expected, DateTime at, CancellationToken cancellationToken)
    {
        var result = await processor.ExecuteAsync(request, cancellationToken);
        if (result.Data?.FailureReason != expected || (expected is null && !result.IsSuccess))
        {
            throw new InvalidOperationException(
                $"Seeding demo {request.Type} at {at:O} ended with '{result.Message}', expected {expected?.ToString() ?? "success"}. " +
                "Reset the database (docker compose down -v) and retry.");
        }
    }

    private static async Task RunBatchAsync(MoneyMovementProcessor processor, DemoCustomer customer, Guid sourceAccountId,
        IReadOnlyList<(Guid TargetAccountId, decimal Amount)> items, string description, bool expectSuccess, CancellationToken cancellationToken)
    {
        var result = await processor.ExecuteBatchAsync(customer.UserId, sourceAccountId, items, description, Guid.NewGuid().ToString(), cancellationToken);
        if (result.IsSuccess != expectSuccess)
        {
            throw new InvalidOperationException($"Seeding demo batch '{description}' ended with '{result.Message}'.");
        }
    }

    // In a transaction like the API's command pipeline, so the row lock lasts until the save.
    private async Task DeactivateAsync(ChangeAccountStatusCommandHandler handler, Guid accountId, CancellationToken cancellationToken)
    {
        await using var transaction = await unitOfWork.BeginTransactionAsync(cancellationToken);
        EnsureSucceeded(await handler.HandleAsync(new ChangeAccountStatusCommandRequest(AccountStatus.Passive) { AccountId = accountId },
            cancellationToken), "demo account deactivation");
        await transaction.CommitAsync(cancellationToken);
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
        // Customer 3 also gets an account that is closed later, so a passive account has history.
        var oldAccount = number == 3
            ? EnsureSucceeded(await accountHandler.HandleAsync(
                new CreateAccountCommandRequest("Old TRY", Currency.TRY) { CustomerId = customer.Id }, cancellationToken), "demo account")
            : null;

        // Demo users sign in with the published password, so the forced change is skipped.
        var user = await userManager.FindByEmailAsync(email)
            ?? throw new InvalidOperationException($"Demo user {email} was not created.");
        user.MustChangePassword = false;
        EnsureSucceeded(await userManager.UpdateAsync(user), "demo user update");

        await transaction.CommitAsync(cancellationToken);
        dbContext.ChangeTracker.Clear();
        return new DemoCustomer(user.Id, tryAccount.Id, foreignAccount.Id, foreignCurrency, oldAccount?.Id);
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

    private sealed record DemoCustomer(Guid UserId, Guid TryAccountId, Guid ForeignAccountId, Currency ForeignCurrency, Guid? OldAccountId);

    // Backdated clock for the demo history; the seeder sets it before each step.
    private sealed class SeedClock : TimeProvider
    {
        public DateTime UtcNow { get; set; }

        public override DateTimeOffset GetUtcNow() => new(UtcNow, TimeSpan.Zero);
    }
}
