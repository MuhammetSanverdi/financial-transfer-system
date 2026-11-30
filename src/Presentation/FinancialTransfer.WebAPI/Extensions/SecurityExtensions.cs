using System.Threading.RateLimiting;
using FinancialTransfer.Application.Constants;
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

            // Per user: limits account-number enumeration through the lookup endpoint.
            options.AddPolicy(AuthPolicies.LookupRateLimit, httpContext => RateLimitPartition.GetFixedWindowLimiter(
                httpContext.User.FindFirst(AuthClaimTypes.Subject)?.Value ?? "anonymous",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = configuration.GetValue("RateLimiting:LookupPermitLimit", 30),
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0
                }));

            // Per user on deposits, withdrawals and transfers.
            options.AddPolicy(AuthPolicies.MoneyRateLimit, httpContext => RateLimitPartition.GetFixedWindowLimiter(
                httpContext.User.FindFirst(AuthClaimTypes.Subject)?.Value ?? "anonymous",
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = configuration.GetValue("RateLimiting:Money:PermitLimit", 30),
                    Window = TimeSpan.FromSeconds(configuration.GetValue("RateLimiting:Money:WindowSeconds", 10)),
                    QueueLimit = 0
                }));
        });

        return services;
    }
}
