namespace FinancialTransfer.Application.Results;

public abstract class Result(bool isSuccess, string? message, ErrorType errorType, IReadOnlyDictionary<string, string[]>? errors) : IResult
{
    public bool IsSuccess { get; } = isSuccess;
    public string? Message { get; } = message;
    public ErrorType ErrorType { get; } = errorType;
    public IReadOnlyDictionary<string, string[]>? Errors { get; } = errors;
}
