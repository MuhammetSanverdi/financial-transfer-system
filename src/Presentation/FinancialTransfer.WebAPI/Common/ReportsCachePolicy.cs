using FinancialTransfer.Application.Constants;
using Microsoft.AspNetCore.OutputCaching;

namespace FinancialTransfer.WebAPI.Common;

// The built-in default policy skips requests with an Authorization header, so reports need their own.
// The key varies by full query string and by user, so one user's report is never served to another.
public sealed class ReportsCachePolicy(TimeSpan expiration) : IOutputCachePolicy
{
    public const string Name = "reports";

    public ValueTask CacheRequestAsync(OutputCacheContext context, CancellationToken cancellationToken)
    {
        var user = context.HttpContext.User.FindFirst(AuthClaimTypes.Subject)?.Value;
        // A zero lifetime disables caching.
        if (expiration <= TimeSpan.Zero || !HttpMethods.IsGet(context.HttpContext.Request.Method) || user is null)
        {
            return ValueTask.CompletedTask;
        }

        context.EnableOutputCaching = true;
        context.AllowCacheLookup = true;
        context.AllowCacheStorage = true;
        context.AllowLocking = true;
        context.ResponseExpirationTimeSpan = expiration;
        context.CacheVaryByRules.QueryKeys = "*";
        context.CacheVaryByRules.VaryByValues["user"] = user;
        return ValueTask.CompletedTask;
    }

    public ValueTask ServeFromCacheAsync(OutputCacheContext context, CancellationToken cancellationToken) => ValueTask.CompletedTask;

    // Only successful reports are stored; errors (e.g. 404) are recomputed.
    public ValueTask ServeResponseAsync(OutputCacheContext context, CancellationToken cancellationToken)
    {
        if (context.HttpContext.Response.StatusCode != StatusCodes.Status200OK)
        {
            context.AllowCacheStorage = false;
        }

        return ValueTask.CompletedTask;
    }
}
