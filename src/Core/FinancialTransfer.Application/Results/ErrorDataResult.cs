namespace FinancialTransfer.Application.Results;

public sealed class ErrorDataResult<T> : DataResult<T>
{
    public ErrorDataResult(ErrorType errorType, string message, IReadOnlyDictionary<string, string[]>? errors = null)
        : base(default, false, message, errorType, errors)
    {
    }

    public ErrorDataResult(T data, ErrorType errorType, string message)
        : base(data, false, message, errorType, null)
    {
    }
}
