using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Behaviors;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using NSubstitute;

namespace FinancialTransfer.UnitTests.Application;

public sealed class TransactionDecoratorTests
{
    public sealed record TestCommand : ICommand<IResult>;
    public sealed record OwnTxCommand : ICommand<IResult>, IHandlesOwnTransaction;

    private readonly IUnitOfWork _unitOfWork = Substitute.For<IUnitOfWork>();
    private readonly IUnitOfWorkTransaction _transaction = Substitute.For<IUnitOfWorkTransaction>();

    public TransactionDecoratorTests() =>
        _unitOfWork.BeginTransactionAsync(Arg.Any<CancellationToken>()).Returns(_transaction);

    [Fact]
    public async Task TransactionDecorator_SuccessResult_Commits()
    {
        var inner = Substitute.For<ICommandHandler<TestCommand, IResult>>();
        inner.HandleAsync(default!, TestContext.Current.CancellationToken).ReturnsForAnyArgs(new SuccessResult());

        await new TransactionDecorator.CommandHandler<TestCommand, IResult>(inner, _unitOfWork)
            .HandleAsync(new TestCommand(), TestContext.Current.CancellationToken);

        await _unitOfWork.Received(1).BeginTransactionAsync(Arg.Any<CancellationToken>());
        await _transaction.Received(1).CommitAsync(Arg.Any<CancellationToken>());
        await _transaction.DidNotReceive().RollbackAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task TransactionDecorator_ErrorResult_RollsBack()
    {
        var inner = Substitute.For<ICommandHandler<TestCommand, IResult>>();
        inner.HandleAsync(default!, TestContext.Current.CancellationToken).ReturnsForAnyArgs(new ErrorResult(ErrorType.Conflict, "x"));

        await new TransactionDecorator.CommandHandler<TestCommand, IResult>(inner, _unitOfWork)
            .HandleAsync(new TestCommand(), TestContext.Current.CancellationToken);

        await _transaction.Received(1).RollbackAsync(Arg.Any<CancellationToken>());
        await _transaction.DidNotReceive().CommitAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task TransactionDecorator_InnerThrows_RollsBackAndRethrows()
    {
        var inner = Substitute.For<ICommandHandler<TestCommand, IResult>>();
        inner.HandleAsync(default!, TestContext.Current.CancellationToken).ReturnsForAnyArgs(Task.FromException<IResult>(new InvalidOperationException("boom")));

        var sut = new TransactionDecorator.CommandHandler<TestCommand, IResult>(inner, _unitOfWork);

        await Should.ThrowAsync<InvalidOperationException>(() => sut.HandleAsync(new TestCommand(), TestContext.Current.CancellationToken));
        await _transaction.Received(1).RollbackAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task TransactionDecorator_CommandHandlesOwnTransaction_DoesNotBegin()
    {
        var inner = Substitute.For<ICommandHandler<OwnTxCommand, IResult>>();
        inner.HandleAsync(default!, TestContext.Current.CancellationToken).ReturnsForAnyArgs(new SuccessResult());

        await new TransactionDecorator.CommandHandler<OwnTxCommand, IResult>(inner, _unitOfWork)
            .HandleAsync(new OwnTxCommand(), TestContext.Current.CancellationToken);

        await _unitOfWork.DidNotReceive().BeginTransactionAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task TransactionDecorator_ActiveTransaction_DoesNotBegin()
    {
        _unitOfWork.HasActiveTransaction.Returns(true);
        var inner = Substitute.For<ICommandHandler<TestCommand, IResult>>();
        inner.HandleAsync(default!, TestContext.Current.CancellationToken).ReturnsForAnyArgs(new SuccessResult());

        await new TransactionDecorator.CommandHandler<TestCommand, IResult>(inner, _unitOfWork)
            .HandleAsync(new TestCommand(), TestContext.Current.CancellationToken);

        await _unitOfWork.DidNotReceive().BeginTransactionAsync(Arg.Any<CancellationToken>());
    }
}
