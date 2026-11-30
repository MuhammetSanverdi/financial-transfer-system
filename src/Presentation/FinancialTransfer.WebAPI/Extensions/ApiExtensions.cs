using System.Text.Json.Serialization;
using FinancialTransfer.WebAPI.Common;
using FinancialTransfer.WebAPI.ExceptionHandlers;
using FinancialTransfer.WebAPI.Filters;
using Microsoft.AspNetCore.OutputCaching;

namespace FinancialTransfer.WebAPI.Extensions;

public static class ApiExtensions
{
    public const string CorsPolicyName = "Client";

    public static IServiceCollection AddApiServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddControllers(options => options.Filters.Add<PasswordChangeRequiredFilter>())
            .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

        services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
        {
            var problem = context.ProblemDetails;
            problem.Type ??= $"https://httpstatuses.io/{problem.Status}";
            problem.Extensions.TryAdd("traceId",
                System.Diagnostics.Activity.Current?.Id ?? context.HttpContext.TraceIdentifier);
        });
        services.AddExceptionHandler<GlobalExceptionHandler>();

        var origins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        services.AddCors(options => options.AddPolicy(CorsPolicyName, policy => policy
            .WithOrigins(origins)
            .AllowAnyHeader()
            .AllowAnyMethod()));

        services.AddHealthChecks().AddDbContextCheck<Persistence.Context.FinancialTransferDbContext>();
        services.AddSingleton(TimeProvider.System);

        services.AddOutputCache();
        // Read lazily from the final configuration, so tests can change the lifetime.
        services.AddOptions<OutputCacheOptions>().Configure<IConfiguration>((options, config) =>
        {
            var seconds = config.GetValue("Reporting:CacheSeconds", 30);
            options.AddPolicy(ReportsCachePolicy.Name, new ReportsCachePolicy(TimeSpan.FromSeconds(seconds)));
        });

        return services;
    }
}
