using FinancialTransfer.Application;
using FinancialTransfer.Infrastructure;
using FinancialTransfer.Persistence;
using FinancialTransfer.Persistence.Context;
using FinancialTransfer.WebAPI.Extensions;
using Microsoft.EntityFrameworkCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.AddSerilogLogging();
builder.Services.AddApplication(builder.Configuration);
builder.Services.AddPersistence(builder.Configuration);
builder.Services.AddInfrastructureServices(builder.Configuration);
builder.Services.AddApiServices(builder.Configuration);
builder.Services.AddApiDocumentation();

var app = builder.Build();

// Skipped by the build-time OpenAPI generator (config flag is off outside Development)
if (app.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
{
    await using var scope = app.Services.CreateAsyncScope();
    var dbContext = scope.ServiceProvider.GetRequiredService<FinancialTransferDbContext>();
    await dbContext.Database.MigrateAsync();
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
app.MapApiDocumentation();
app.MapHealthChecks("/health");
app.MapControllers();

await app.RunAsync();

public partial class Program;
