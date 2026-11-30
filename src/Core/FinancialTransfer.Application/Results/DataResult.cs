namespace FinancialTransfer.Application.Results;

public abstract class DataResult<T>(T? data, bool isSuccess, string? message, ErrorType errorType, IReadOnlyDictionary<string, string[]>? errors)
    : Result(isSuccess, message, errorType, errors), IDataResult<T>
{
    public T? Data { get; } = data;
}
