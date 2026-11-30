using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;

namespace FinancialTransfer.Application.Behaviors;

public static class TransactionDecorator
{
    public sealed class CommandHandler<TCommand, TResponse>(
        ICommandHandler<TCommand, TResponse> inner,
        IUnitOfWork unitOfWork) : ICommandHandler<TCommand, TResponse>
        where TCommand : ICommand<TResponse>
        where TResponse : IResult
    {
        public async Task<TResponse> HandleAsync(TCommand command, CancellationToken cancellationToken)
        {
            if (command is IHandlesOwnTransaction || unitOfWork.HasActiveTransaction)
            {
                return await inner.HandleAsync(command, cancellationToken);
            }

            await using var transaction = await unitOfWork.BeginTransactionAsync(cancellationToken);
            TResponse response;
            try
            {
                response = await inner.HandleAsync(command, cancellationToken);
            }
            catch
            {
                await transaction.RollbackAsync(CancellationToken.None);
                throw;
            }

            if (response.IsSuccess)
            {
                await transaction.CommitAsync(cancellationToken);
            }
            else
            {
                await transaction.RollbackAsync(cancellationToken);
            }

            return response;
        }
    }
}
