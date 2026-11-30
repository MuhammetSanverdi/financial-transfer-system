namespace FinancialTransfer.Application.Results;

public sealed class SuccessResult(string? message = null) : Result(true, message, ErrorType.None, null);
