using System.Text;
using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Infrastructure.Identity;
using FinancialTransfer.Infrastructure.Services;
using FinancialTransfer.Infrastructure.TokenService;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace FinancialTransfer.Infrastructure;

public static class ServiceRegistration
{
    public static IServiceCollection AddInfrastructureServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddHttpContextAccessor();
        services.AddSingleton<IBusinessCalendar, BusinessCalendar>();
        services.AddScoped<ICurrentUserService, CurrentUserService>();

        services.AddIdentityRules();
        services.AddScoped<IIdentityService, IdentityService>();

        services.AddJwtAuthentication(configuration);
        services.AddSingleton<ITokenService, JWTTokenService>();

        return services;
    }

    private static void AddIdentityRules(this IServiceCollection services) =>
        services.Configure<IdentityOptions>(options =>
        {
            options.Password.RequiredLength = PasswordRules.MinLength;
            options.Password.RequireUppercase = true;
            options.Password.RequireLowercase = true;
            options.Password.RequireDigit = true;
            options.Password.RequireNonAlphanumeric = true;
            options.User.RequireUniqueEmail = true;
            options.Lockout.AllowedForNewUsers = true;
            options.Lockout.MaxFailedAccessAttempts = 5;
            options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
        });

    private static void AddJwtAuthentication(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<TokenSettings>()
            .Bind(configuration.GetSection(TokenSettings.SectionName))
            .ValidateDataAnnotations()
            .Validate(s => Encoding.UTF8.GetByteCount(s.SigningKey) >= TokenSettings.MinSigningKeyBytes,
                $"{TokenSettings.SectionName}:SigningKey must be at least {TokenSettings.MinSigningKeyBytes} bytes.")
            .ValidateOnStart();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();

        // Configured from TokenSettings lazily, so the same validated settings sign and verify tokens.
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<IOptions<TokenSettings>>((options, tokenSettings) =>
            {
                var settings = tokenSettings.Value;
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = settings.Issuer,
                    ValidateAudience = true,
                    ValidAudience = settings.Audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = JWTTokenService.CreateSigningKey(settings),
                    ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30),
                    NameClaimType = AuthClaimTypes.Subject,
                    RoleClaimType = AuthClaimTypes.Role
                };
            });
    }
}
