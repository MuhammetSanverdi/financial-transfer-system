using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete.Identity;
using FinancialTransfer.Persistence.Context;
using FinancialTransfer.Persistence.Repositories;
using FinancialTransfer.Persistence.Repositories.Generic;
using FinancialTransfer.Persistence.Seeding;
using FinancialTransfer.Persistence.UnitOfWorks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.Persistence;

public static class ServiceRegistration
{
    public const string ConnectionStringName = "FinancialTransferDb";

    public static IServiceCollection AddPersistence(this IServiceCollection services, IConfiguration configuration)
    {
        // Resolved lazily so configuration added after registration (e.g. by tests) is honored
        services.AddDbContextPool<FinancialTransferDbContext>(options => options
            .UseNpgsql(configuration.GetConnectionString(ConnectionStringName)
                ?? throw new InvalidOperationException($"Connection string '{ConnectionStringName}' is missing."))
            .UseSnakeCaseNamingConvention());

        services.AddScoped(typeof(IReadRepository<>), typeof(ReadRepository<>));
        services.AddScoped(typeof(IWriteRepository<>), typeof(WriteRepository<>));
        services.AddScoped<IUnitOfWork, UnitOfWork>();
        services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();

        // Stores only; password/lockout rules are configured in Infrastructure.
        services.AddIdentityCore<AppUser>()
            .AddRoles<AppRole>()
            .AddEntityFrameworkStores<FinancialTransferDbContext>();
        services.AddScoped<DatabaseSeeder>();

        return services;
    }
}
