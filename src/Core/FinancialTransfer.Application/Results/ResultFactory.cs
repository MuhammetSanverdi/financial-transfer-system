using System.Collections.Concurrent;
using System.Linq.Expressions;

namespace FinancialTransfer.Application.Results;

public static class ResultFactory
{
    private delegate IResult Creator(ErrorType errorType, string message, IReadOnlyDictionary<string, string[]>? errors);

    private static readonly ConcurrentDictionary<Type, Creator> Creators = new();

    public static TResponse Failure<TResponse>(ErrorType errorType, string message, IReadOnlyDictionary<string, string[]>? errors = null)
        where TResponse : IResult =>
        (TResponse)Creators.GetOrAdd(typeof(TResponse), CreateCreator)(errorType, message, errors);

    private static Creator CreateCreator(Type responseType)
    {
        if (responseType == typeof(IResult))
        {
            return (errorType, message, errors) => new ErrorResult(errorType, message, errors);
        }

        if (responseType.IsGenericType && responseType.GetGenericTypeDefinition() == typeof(IDataResult<>))
        {
            var resultType = typeof(ErrorDataResult<>).MakeGenericType(responseType.GetGenericArguments());
            var constructor = resultType.GetConstructor([typeof(ErrorType), typeof(string), typeof(IReadOnlyDictionary<string, string[]>)])!;
            var parameters = new[]
            {
                Expression.Parameter(typeof(ErrorType)),
                Expression.Parameter(typeof(string)),
                Expression.Parameter(typeof(IReadOnlyDictionary<string, string[]>))
            };
            return Expression.Lambda<Creator>(Expression.New(constructor, parameters), parameters).Compile();
        }

        throw new InvalidOperationException($"Cannot create a failure result for {responseType}.");
    }
}
