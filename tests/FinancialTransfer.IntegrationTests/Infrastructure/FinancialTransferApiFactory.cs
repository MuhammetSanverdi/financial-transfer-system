using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace FinancialTransfer.IntegrationTests.Infrastructure;

[CollectionDefinition("Api")]
public sealed class ApiCollection : ICollectionFixture<FinancialTransferApiFactory>;

public sealed class FinancialTransferApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string AdminEmail = "admin@test.local";
    public const string AdminPassword = "Admin123!";

    private readonly PostgresFixture _postgres = new();

    public async ValueTask InitializeAsync()
    {
        await _postgres.StartAsync(TestContext.Current.CancellationToken);
        // Building the server runs the startup migrations
        _ = Server;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        // Room for the concurrency tests' parallel requests.
        builder.UseSetting("ConnectionStrings:FinancialTransferDb", $"{_postgres.ConnectionString};Maximum Pool Size=100");
        builder.UseSetting("Database:ApplyMigrationsOnStartup", "true");
        builder.UseSetting("Docs:Enabled", "true");
        builder.UseSetting("Seed:CreateAdmin", "true");
        builder.UseSetting("Seed:AdminEmail", AdminEmail);
        builder.UseSetting("Seed:AdminPassword", AdminPassword);
        builder.UseSetting("RateLimiting:PermitLimit", "10000");
        builder.UseSetting("RateLimiting:Money:PermitLimit", "10000");
        // No output cache by default so tests see fresh reports; cache tests enable it on their own host.
        builder.UseSetting("Reporting:CacheSeconds", "0");
        builder.UseSetting("Jwt:SigningKey", "integration-tests-only-signing-key-0123456789abcdef");
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await _postgres.DisposeAsync();
    }
}
