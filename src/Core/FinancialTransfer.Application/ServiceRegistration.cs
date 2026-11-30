using System.Reflection;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Behaviors;
using FinancialTransfer.Application.Mapping;
using FinancialTransfer.Application.Options;
using FinancialTransfer.Application.Services;
using FinancialTransfer.Application.Services.Auth;
using FinancialTransfer.Application.Services.MoneyMovement;
using FluentValidation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.Application;

public static class ServiceRegistration
{
    public static IServiceCollection AddApplication(this IServiceCollection services, IConfiguration configuration)
    {
        var assembly = Assembly.GetExecutingAssembly();

        services.Scan(scan => scan.FromAssemblies(assembly)
            .AddClasses(c => c.AssignableToAny(typeof(ICommandHandler<,>), typeof(IQueryHandler<,>))
                .Where(t => !t.IsGenericTypeDefinition), publicOnly: false)
            .AsImplementedInterfaces()
            .WithScopedLifetime());

        services.AddValidatorsFromAssembly(assembly, includeInternalTypes: true);

        // Decorators wrap in registration order, so the last one is outermost.
        services.TryDecorate(typeof(ICommandHandler<,>), typeof(TransactionDecorator.CommandHandler<,>));
        services.TryDecorate(typeof(ICommandHandler<,>), typeof(ValidationDecorator.CommandHandler<,>));
        services.TryDecorate(typeof(ICommandHandler<,>), typeof(LoggingDecorator.CommandHandler<,>));
        services.TryDecorate(typeof(IQueryHandler<,>), typeof(ValidationDecorator.QueryHandler<,>));
        services.TryDecorate(typeof(IQueryHandler<,>), typeof(LoggingDecorator.QueryHandler<,>));

        services.AddOptions<TransactionOptions>().Bind(configuration.GetSection(TransactionOptions.SectionName))
            .ValidateDataAnnotations().ValidateOnStart();
        services.AddOptions<ReportingOptions>().Bind(configuration.GetSection(ReportingOptions.SectionName))
            .ValidateDataAnnotations().ValidateOnStart();

        services.AddSingleton(MapsterConfig.Create());
        services.AddSingleton<IMapper, Mapper>();
        services.AddScoped<AuthTokenIssuer>();
        services.AddScoped<AccountAccessGuard>();
        services.AddScoped<ReportScopeResolver>();
        services.AddScoped<MoneyMovementProcessor>();

        return services;
    }
}
