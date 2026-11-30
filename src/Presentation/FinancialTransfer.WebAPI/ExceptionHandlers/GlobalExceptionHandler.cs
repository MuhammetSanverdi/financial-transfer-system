using FinancialTransfer.Application.Constants;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FinancialTransfer.WebAPI.ExceptionHandlers;

public sealed class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    private const int ClientClosedRequest = 499;

    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        if (exception is OperationCanceledException && httpContext.RequestAborted.IsCancellationRequested)
        {
            logger.LogInformation("Request was cancelled by the client: {Method} {Path}",
                httpContext.Request.Method, httpContext.Request.Path);
            httpContext.Response.StatusCode = ClientClosedRequest;
            return true;
        }

        int status;
        string title;
        if (exception is BadHttpRequestException)
        {
            status = StatusCodes.Status400BadRequest;
            title = ResponseMessages.InvalidRequest;
            logger.LogWarning(exception, "Bad request: {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }
        else if (exception is DbUpdateConcurrencyException)
        {
            status = StatusCodes.Status409Conflict;
            title = ResponseMessages.ConflictingChange;
            logger.LogWarning(exception, "Concurrent update conflict: {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }
        else if (exception is DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } })
        {
            status = StatusCodes.Status409Conflict;
            title = ResponseMessages.ConflictingChange;
            logger.LogWarning(exception, "Unique constraint violation: {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }
        else
        {
            status = StatusCodes.Status500InternalServerError;
            title = ResponseMessages.UnexpectedError;
            logger.LogError(exception, "Unhandled exception: {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }

        var problem = ResultHttpMapper.CreateProblemDetails(status, title, httpContext);
        httpContext.Response.StatusCode = status;
        await httpContext.Response.WriteAsJsonAsync(problem, options: null, contentType: "application/problem+json", cancellationToken);
        return true;
    }
}
