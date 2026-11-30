using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Behaviors;
using FinancialTransfer.Application.Results;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;

namespace FinancialTransfer.UnitTests.Application;

public sealed class LoggingDecoratorTests
{
    public sealed record TestCommand : ICommand<IResult>;

    private readonly ICommandHandler<TestCommand, IResult> _inner = Substitute.For<ICommandHandler<TestCommand, IResult>>();

    private LoggingDecorator.CommandHandler<TestCommand, IResult> CreateSut() =>
        new(_inner, NullLogger<LoggingDecorator.CommandHandler<TestCommand, IResult>>.Instance);

    [Fact]
    public async Task LoggingDecorator_SuccessResult_ReturnsInnerResultUnchanged()
    {
        IResult expected = new SuccessResult();
        _inner.HandleAsync(default!, TestContext.Current.CancellationToken).ReturnsForAnyArgs(expected);

        var result = await CreateSut().HandleAsync(new TestCommand(), TestContext.Current.CancellationToken);

        result.ShouldBeSameAs(expected);
    }

    [Fact]
    public async Task LoggingDecorator_ErrorResult_ReturnsInnerResultUnchanged()
    {
        IResult expected = new ErrorResult(ErrorType.Conflict, "x");
        _inner.HandleAsync(default!, TestContext.Current.CancellationToken).ReturnsForAnyArgs(expected);

        var result = await CreateSut().HandleAsync(new TestCommand(), TestContext.Current.CancellationToken);

        result.ShouldBeSameAs(expected);
    }

    [Fact]
    public async Task LoggingDecorator_InnerThrows_Rethrows()
    {
        _inner.HandleAsync(default!, TestContext.Current.CancellationToken)
            .ReturnsForAnyArgs(Task.FromException<IResult>(new InvalidOperationException("boom")));

        await Should.ThrowAsync<InvalidOperationException>(() =>
            CreateSut().HandleAsync(new TestCommand(), TestContext.Current.CancellationToken));
    }
}
