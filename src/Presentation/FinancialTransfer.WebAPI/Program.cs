using FinancialTransfer.Application;
using FinancialTransfer.Infrastructure;
using FinancialTransfer.Persistence;
using FinancialTransfer.Persistence.Context;
using FinancialTransfer.Persistence.Seeding;
using FinancialTransfer.WebAPI.Extensions;
using Microsoft.EntityFrameworkCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.AddSerilogLogging();
builder.Services.AddApplication(builder.Configuration);
builder.Services.AddPersistence(builder.Configuration);
builder.Services.AddInfrastructureServices(builder.Configuration);
builder.Services.AddApiServices(builder.Configuration);
builder.Services.AddApiSecurity(builder.Configuration);
builder.Services.AddApiDocumentation();

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<FinancialTransferDbContext>().Database.MigrateAsync();
}

// Roles come from migrations (HasData); only the admin user is created at runtime.
if (app.Configuration.GetValue<bool>("Seed:CreateAdmin"))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<DatabaseSeeder>().SeedAsync(CancellationToken.None);
}

if (app.Configuration.GetValue<bool>("Seed:DemoData"))
{
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<DatabaseSeeder>().SeedDemoDataAsync(CancellationToken.None);
}

// First, so logging and rate limiting see the real client IP behind the proxy.
if (app.Configuration.GetValue<bool>("ForwardedHeaders:Enabled"))
{
    app.UseForwardedHeaders();
}

app.UseSerilogRequestLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();

// Containers terminate TLS at the proxy
if (!string.Equals(Environment.GetEnvironmentVariable("DOTNET_RUNNING_IN_CONTAINER"), "true", StringComparison.OrdinalIgnoreCase))
{
    app.UseHttpsRedirection();
}

app.UseCors(ApiExtensions.CorsPolicyName);
// After authentication, so the lookup limit can partition by user.
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();
app.MapApiDocumentation();
app.MapHealthChecks("/health");

// Secure by default: every controller action needs a valid token unless marked [AllowAnonymous].
app.MapControllers().RequireAuthorization();

await app.RunAsync();

public partial class Program;
