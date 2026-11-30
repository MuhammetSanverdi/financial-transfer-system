using FinancialTransfer.Application.Constants;
using FinancialTransfer.WebAPI.ExceptionHandlers;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace FinancialTransfer.UnitTests.WebApi;

public sealed class GlobalExceptionHandlerTests
{
    private readonly CapturingLogger _logger = new();

    [Fact]
    public async Task GlobalExceptionHandler_ClientAborted_Returns499AndLogsInformation()
    {
        using var cts = new CancellationTokenSource();
        await cts.CancelAsync();
        var context = new DefaultHttpContext { RequestAborted = cts.Token };
        context.Response.Body = new MemoryStream();

        var handled = await new GlobalExceptionHandler(_logger)
            .TryHandleAsync(context, new OperationCanceledException(), CancellationToken.None);

        handled.ShouldBeTrue();
        context.Response.StatusCode.ShouldBe(499);
        context.Response.Body.Length.ShouldBe(0);
        _logger.Levels.ShouldBe([LogLevel.Information]);
    }

    [Fact]
    public async Task GlobalExceptionHandler_UnhandledException_Returns500AndLogsError()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        var handled = await new GlobalExceptionHandler(_logger)
            .TryHandleAsync(context, new InvalidOperationException("boom"), CancellationToken.None);

        handled.ShouldBeTrue();
        context.Response.StatusCode.ShouldBe(500);
        context.Response.Body.Position = 0;
        new StreamReader(context.Response.Body).ReadToEnd().ShouldContain(ResponseMessages.UnexpectedError);
        _logger.Levels.ShouldBe([LogLevel.Error]);
    }

    [Fact]
    public async Task GlobalExceptionHandler_BadHttpRequest_Returns400()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        await new GlobalExceptionHandler(_logger)
            .TryHandleAsync(context, new BadHttpRequestException("bad"), CancellationToken.None);

        context.Response.StatusCode.ShouldBe(400);
    }

    [Fact]
    public async Task GlobalExceptionHandler_UniqueViolation_Returns409AndLogsWarning()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();
        var exception = new DbUpdateException("dup", new PostgresException("dup", "ERROR", "ERROR", PostgresErrorCodes.UniqueViolation));

        await new GlobalExceptionHandler(_logger).TryHandleAsync(context, exception, CancellationToken.None);

        context.Response.StatusCode.ShouldBe(409);
        context.Response.Body.Position = 0;
        new StreamReader(context.Response.Body).ReadToEnd().ShouldContain(ResponseMessages.ConflictingChange);
        _logger.Levels.ShouldBe([LogLevel.Warning]);
    }

    [Fact]
    public async Task GlobalExceptionHandler_ConcurrencyConflict_Returns409AndLogsWarning()
    {
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        await new GlobalExceptionHandler(_logger).TryHandleAsync(context, new DbUpdateConcurrencyException("stale"), CancellationToken.None);

        context.Response.StatusCode.ShouldBe(409);
        context.Response.Body.Position = 0;
        new StreamReader(context.Response.Body).ReadToEnd().ShouldContain(ResponseMessages.ConflictingChange);
        _logger.Levels.ShouldBe([LogLevel.Warning]);
    }

    private sealed class CapturingLogger : ILogger<GlobalExceptionHandler>
    {
        public List<LogLevel> Levels { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) => Levels.Add(logLevel);
    }
}
