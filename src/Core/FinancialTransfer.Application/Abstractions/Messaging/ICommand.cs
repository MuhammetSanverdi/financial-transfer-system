using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Abstractions.Messaging;

public interface ICommand<TResponse> where TResponse : IResult;
