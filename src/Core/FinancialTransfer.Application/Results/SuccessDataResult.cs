namespace FinancialTransfer.Application.Results;

public sealed class SuccessDataResult<T>(T data, string? message = null) : DataResult<T>(data, true, message, ErrorType.None, null);
