using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Abstractions.Messaging;

public interface IQuery<TResponse> where TResponse : IResult;
