using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Abstractions.Messaging;

public interface IQueryHandler<in TQuery, TResponse>
    where TQuery : IQuery<TResponse>
    where TResponse : IResult
{
    Task<TResponse> HandleAsync(TQuery query, CancellationToken cancellationToken);
}
