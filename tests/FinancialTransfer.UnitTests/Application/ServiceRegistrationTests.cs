using System.Reflection;
using NSubstitute;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Application;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Behaviors;
using FinancialTransfer.Application.Results;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace FinancialTransfer.UnitTests.Application;

public sealed class ServiceRegistrationTests
{
    public sealed record WiringCommand : ICommand<IResult>;
    public sealed record WiringQuery : IQuery<IResult>;

    public sealed class WiringCommandHandler : ICommandHandler<WiringCommand, IResult>
    {
        public Task<IResult> HandleAsync(WiringCommand command, CancellationToken cancellationToken) =>
            Task.FromResult<IResult>(new SuccessResult());
    }

    public sealed class WiringQueryHandler : IQueryHandler<WiringQuery, IResult>
    {
        public Task<IResult> HandleAsync(WiringQuery query, CancellationToken cancellationToken) =>
            Task.FromResult<IResult>(new SuccessResult());
    }

    private static IServiceCollection NewServices() =>
        new ServiceCollection().AddSingleton(typeof(ILogger<>), typeof(NullLogger<>))
            .AddScoped(_ => Substitute.For<IUnitOfWork>());

    // Scrutor decorates handlers already registered, so test handlers are added before AddApplication.
    private static ServiceProvider Build(Action<IServiceCollection>? register = null)
    {
        var services = NewServices();
        register?.Invoke(services);
        services.AddApplication(new ConfigurationBuilder().Build());
        return services.BuildServiceProvider();
    }

    private static object Inner(object decorator) =>
        decorator.GetType().GetFields(BindingFlags.Instance | BindingFlags.NonPublic)
            .Select(f => f.GetValue(decorator)!)
            .Single(v => v.GetType().GetInterfaces().Any(i => i.IsGenericType &&
                (i.GetGenericTypeDefinition() == typeof(ICommandHandler<,>) || i.GetGenericTypeDefinition() == typeof(IQueryHandler<,>))));

    [Fact]
    public void AddApplication_NoHandlersRegistered_DoesNotThrow()
    {
        Should.NotThrow(() => Build());
    }

    [Fact]
    public void AddApplication_CommandHandler_IsWrappedLoggingValidationTransaction()
    {
        using var provider = Build(s => s.AddScoped<ICommandHandler<WiringCommand, IResult>, WiringCommandHandler>());
        using var scope = provider.CreateScope();
        scope.ServiceProvider.GetServices<ICommandHandler<WiringCommand, IResult>>().Count().ShouldBe(1);

        var logging = scope.ServiceProvider.GetRequiredService<ICommandHandler<WiringCommand, IResult>>();
        var validation = Inner(logging);
        var transaction = Inner(validation);

        logging.ShouldBeOfType<LoggingDecorator.CommandHandler<WiringCommand, IResult>>();
        validation.ShouldBeOfType<ValidationDecorator.CommandHandler<WiringCommand, IResult>>();
        transaction.ShouldBeOfType<TransactionDecorator.CommandHandler<WiringCommand, IResult>>();
        Inner(transaction).ShouldBeOfType<WiringCommandHandler>();
    }

    [Fact]
    public void AddApplication_QueryHandler_IsWrappedLoggingValidation()
    {
        using var provider = Build(s => s.AddScoped<IQueryHandler<WiringQuery, IResult>, WiringQueryHandler>());
        using var scope = provider.CreateScope();
        scope.ServiceProvider.GetServices<IQueryHandler<WiringQuery, IResult>>().Count().ShouldBe(1);

        var logging = scope.ServiceProvider.GetRequiredService<IQueryHandler<WiringQuery, IResult>>();
        var validation = Inner(logging);

        logging.ShouldBeOfType<LoggingDecorator.QueryHandler<WiringQuery, IResult>>();
        validation.ShouldBeOfType<ValidationDecorator.QueryHandler<WiringQuery, IResult>>();
        Inner(validation).ShouldBeOfType<WiringQueryHandler>();
    }
}
