namespace FinancialTransfer.Application.Results;

// Decorators only know TResponse; this picks the matching error result. Runs only on failures, so no caching.
public static class ResultFactory
{
    public static TResponse Failure<TResponse>(ErrorType errorType, string message, IReadOnlyDictionary<string, string[]>? errors = null)
        where TResponse : IResult
    {
        var type = typeof(TResponse);
        if (type == typeof(IResult))
        {
            return (TResponse)(IResult)new ErrorResult(errorType, message, errors);
        }

        if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(IDataResult<>))
        {
            var resultType = typeof(ErrorDataResult<>).MakeGenericType(type.GenericTypeArguments);
            return (TResponse)Activator.CreateInstance(resultType, errorType, message, errors)!;
        }

        throw new InvalidOperationException($"Cannot create a failure result for {type}.");
    }
}
