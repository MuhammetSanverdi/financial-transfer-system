using System.Diagnostics;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Results;
using Microsoft.Extensions.Logging;

namespace FinancialTransfer.Application.Behaviors;

// Never logs the request body: it may carry credentials or personal data.
public static class LoggingDecorator
{
    public sealed class CommandHandler<TCommand, TResponse>(
        ICommandHandler<TCommand, TResponse> inner,
        ILogger<CommandHandler<TCommand, TResponse>> logger) : ICommandHandler<TCommand, TResponse>
        where TCommand : ICommand<TResponse>
        where TResponse : IResult
    {
        public Task<TResponse> HandleAsync(TCommand command, CancellationToken cancellationToken) =>
            LogAsync(logger, typeof(TCommand).Name, () => inner.HandleAsync(command, cancellationToken));
    }

    public sealed class QueryHandler<TQuery, TResponse>(
        IQueryHandler<TQuery, TResponse> inner,
        ILogger<QueryHandler<TQuery, TResponse>> logger) : IQueryHandler<TQuery, TResponse>
        where TQuery : IQuery<TResponse>
        where TResponse : IResult
    {
        public Task<TResponse> HandleAsync(TQuery query, CancellationToken cancellationToken) =>
            LogAsync(logger, typeof(TQuery).Name, () => inner.HandleAsync(query, cancellationToken));
    }

    private static async Task<TResponse> LogAsync<TResponse>(ILogger logger, string name, Func<Task<TResponse>> handle)
        where TResponse : IResult
    {
        var started = Stopwatch.GetTimestamp();
        try
        {
            var response = await handle();
            logger.LogInformation("{Request} handled in {ElapsedMs} ms. Success: {IsSuccess}, ErrorType: {ErrorType}",
                name, Stopwatch.GetElapsedTime(started).TotalMilliseconds, response.IsSuccess, response.ErrorType);
            return response;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "{Request} failed after {ElapsedMs} ms", name, Stopwatch.GetElapsedTime(started).TotalMilliseconds);
            throw;
        }
    }
}
