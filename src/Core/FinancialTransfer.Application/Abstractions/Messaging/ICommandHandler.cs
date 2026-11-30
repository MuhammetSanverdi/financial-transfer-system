using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Abstractions.Messaging;

public interface ICommandHandler<in TCommand, TResponse>
    where TCommand : ICommand<TResponse>
    where TResponse : IResult
{
    Task<TResponse> HandleAsync(TCommand command, CancellationToken cancellationToken);
}
