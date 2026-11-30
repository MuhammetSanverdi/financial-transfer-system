using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FluentValidation;

namespace FinancialTransfer.Application.Behaviors;

public static class ValidationDecorator
{
    public sealed class CommandHandler<TCommand, TResponse>(
        ICommandHandler<TCommand, TResponse> inner,
        IEnumerable<IValidator<TCommand>> validators) : ICommandHandler<TCommand, TResponse>
        where TCommand : ICommand<TResponse>
        where TResponse : IResult
    {
        public async Task<TResponse> HandleAsync(TCommand command, CancellationToken cancellationToken) =>
            await ValidateAsync(command, validators, cancellationToken) is { } errors
                ? ResultFactory.Failure<TResponse>(ErrorType.Validation, ResponseMessages.ValidationFailed, errors)
                : await inner.HandleAsync(command, cancellationToken);
    }

    public sealed class QueryHandler<TQuery, TResponse>(
        IQueryHandler<TQuery, TResponse> inner,
        IEnumerable<IValidator<TQuery>> validators) : IQueryHandler<TQuery, TResponse>
        where TQuery : IQuery<TResponse>
        where TResponse : IResult
    {
        public async Task<TResponse> HandleAsync(TQuery query, CancellationToken cancellationToken) =>
            await ValidateAsync(query, validators, cancellationToken) is { } errors
                ? ResultFactory.Failure<TResponse>(ErrorType.Validation, ResponseMessages.ValidationFailed, errors)
                : await inner.HandleAsync(query, cancellationToken);
    }

    private static async Task<Dictionary<string, string[]>?> ValidateAsync<TRequest>(
        TRequest request,
        IEnumerable<IValidator<TRequest>> validators,
        CancellationToken cancellationToken)
    {
        var failures = new List<FluentValidation.Results.ValidationFailure>();
        foreach (var validator in validators)
        {
            failures.AddRange((await validator.ValidateAsync(request, cancellationToken)).Errors);
        }

        if (failures.Count == 0)
        {
            return null;
        }

        return failures
            .GroupBy(f => ToCamelCase(f.PropertyName))
            .ToDictionary(g => g.Key, g => g.Select(f => f.ErrorMessage).ToArray());
    }

    // Lower-cases the first char of each dotted segment: "Items[0].Amount" -> "items[0].amount".
    private static string ToCamelCase(string propertyName) =>
        string.Join('.', propertyName.Split('.').Select(s => s.Length > 0 ? char.ToLowerInvariant(s[0]) + s[1..] : s));
}
