using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Infrastructure.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.Infrastructure;

public static class ServiceRegistration
{
    public static IServiceCollection AddInfrastructureServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddHttpContextAccessor();
        services.AddSingleton<IBusinessCalendar, BusinessCalendar>();
        services.AddScoped<ICurrentUserService, CurrentUserService>();
        return services;
    }
}
