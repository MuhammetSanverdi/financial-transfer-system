using System.Text.Json.Serialization;
using FinancialTransfer.WebAPI.ExceptionHandlers;
using FinancialTransfer.WebAPI.Filters;

namespace FinancialTransfer.WebAPI.Extensions;

public static class ApiExtensions
{
    public const string CorsPolicyName = "Client";

    public static IServiceCollection AddApiServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddControllers(options => options.Filters.Add<PasswordChangeRequiredFilter>())
            .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

        // The OpenAPI generator reads these options, not the MVC ones: string enums and plain numbers in the document.
        services.ConfigureHttpJsonOptions(o =>
        {
            o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
            o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
        });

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

        return services;
    }
}
