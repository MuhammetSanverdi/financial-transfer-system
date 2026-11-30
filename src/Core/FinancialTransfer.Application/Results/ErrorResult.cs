namespace FinancialTransfer.Application.Results;

public sealed class ErrorResult(ErrorType errorType, string message, IReadOnlyDictionary<string, string[]>? errors = null)
    : Result(false, message, errorType, errors);
