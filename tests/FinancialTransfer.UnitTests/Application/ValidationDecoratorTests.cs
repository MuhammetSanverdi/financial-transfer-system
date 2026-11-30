using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Behaviors;
using FinancialTransfer.Application.Results;
using FluentValidation;
using NSubstitute;

namespace FinancialTransfer.UnitTests.Application;

public sealed class ValidationDecoratorTests
{
    public sealed record TestCommand(decimal Amount) : ICommand<IResult>;

    private sealed class TestValidator : AbstractValidator<TestCommand>
    {
        public TestValidator() => RuleFor(x => x.Amount).GreaterThan(0).WithMessage("Amount must be positive.");
    }

    public sealed record KeyCommand(string IdempotencyKey) : ICommand<IResult>;
    public sealed record TestQuery(decimal Amount) : IQuery<IResult>;

    private sealed class KeyValidator : AbstractValidator<KeyCommand>
    {
        public KeyValidator() => RuleFor(x => x.IdempotencyKey).NotEmpty().WithMessage("Key required.");
    }

    private sealed class SecondValidator : AbstractValidator<TestCommand>
    {
        public SecondValidator() => RuleFor(x => x.Amount).LessThan(0).WithMessage("Amount must be negative.");
    }

    private sealed class QueryValidator : AbstractValidator<TestQuery>
    {
        public QueryValidator() => RuleFor(x => x.Amount).GreaterThan(0).WithMessage("Amount must be positive.");
    }

    private readonly ICommandHandler<TestCommand, IResult> _inner = Substitute.For<ICommandHandler<TestCommand, IResult>>();

    private ValidationDecorator.CommandHandler<TestCommand, IResult> CreateSut() =>
        new(_inner, [new TestValidator()]);

    [Fact]
    public async Task ValidationDecorator_InvalidRequest_ReturnsValidationErrorAndSkipsInner()
    {
        var result = await CreateSut().HandleAsync(new TestCommand(0), TestContext.Current.CancellationToken);

        result.IsSuccess.ShouldBeFalse();
        result.ErrorType.ShouldBe(ErrorType.Validation);
        result.Errors!["amount"].ShouldContain("Amount must be positive.");
        await _inner.DidNotReceiveWithAnyArgs().HandleAsync(default!, TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task ValidationDecorator_ValidRequest_CallsInner()
    {
        var command = new TestCommand(5);
        var expected = new SuccessResult();
        _inner.HandleAsync(command, Arg.Any<CancellationToken>()).Returns(expected);

        var result = await CreateSut().HandleAsync(command, TestContext.Current.CancellationToken);

        result.ShouldBeSameAs(expected);
    }

    [Fact]
    public async Task ValidationDecorator_TwoFailingValidators_AggregatesErrors()
    {
        var sut = new ValidationDecorator.CommandHandler<TestCommand, IResult>(_inner, [new TestValidator(), new SecondValidator()]);

        var result = await sut.HandleAsync(new TestCommand(0), TestContext.Current.CancellationToken);

        result.Errors!["amount"].ShouldBe(["Amount must be positive.", "Amount must be negative."], ignoreOrder: true);
    }

    [Fact]
    public async Task ValidationDecorator_InvalidQuery_ReturnsValidationErrorAndSkipsInner()
    {
        var inner = Substitute.For<IQueryHandler<TestQuery, IResult>>();
        var sut = new ValidationDecorator.QueryHandler<TestQuery, IResult>(inner, [new QueryValidator()]);

        var result = await sut.HandleAsync(new TestQuery(0), TestContext.Current.CancellationToken);

        result.ErrorType.ShouldBe(ErrorType.Validation);
        await inner.DidNotReceiveWithAnyArgs().HandleAsync(default!, TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task ValidationDecorator_PascalCaseProperty_UsesCamelCaseKey()
    {
        var inner = Substitute.For<ICommandHandler<KeyCommand, IResult>>();
        var sut = new ValidationDecorator.CommandHandler<KeyCommand, IResult>(inner, [new KeyValidator()]);

        var result = await sut.HandleAsync(new KeyCommand(""), TestContext.Current.CancellationToken);

        result.Errors!.Keys.ShouldBe(["idempotencyKey"]);
    }
}
