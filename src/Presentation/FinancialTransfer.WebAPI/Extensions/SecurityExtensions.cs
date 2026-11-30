using System.Threading.RateLimiting;
using FinancialTransfer.Domain.Concrete.Identity;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.RateLimiting;

namespace FinancialTransfer.WebAPI.Extensions;

public static class SecurityExtensions
{
    public static IServiceCollection AddApiSecurity(this IServiceCollection services)
    {
        services.AddAuthorizationBuilder()
            .AddPolicy(AuthPolicies.AdminOnly, policy => policy.RequireRole(RoleNames.Admin))
            .AddPolicy(AuthPolicies.CustomerOnly, policy => policy.RequireRole(RoleNames.Customer));

        services.AddRateLimiter(options => options.RejectionStatusCode = StatusCodes.Status429TooManyRequests);

        // Read lazily from the final configuration, so tests can raise the limit.
        services.AddOptions<RateLimiterOptions>().Configure<IConfiguration>((options, configuration) =>
        {
            var permitLimit = configuration.GetValue("RateLimiting:PermitLimit", 10);
            options.AddPolicy(AuthPolicies.AuthRateLimit, httpContext => RateLimitPartition.GetFixedWindowLimiter(
                httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = permitLimit,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0
                }));
        });

        return services;
    }
}
