namespace FinancialTransfer.Application.Results;

public interface IResult
{
    bool IsSuccess { get; }
    string? Message { get; }
    ErrorType ErrorType { get; }
    IReadOnlyDictionary<string, string[]>? Errors { get; }
}
