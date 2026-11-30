using FinancialTransfer.WebAPI.OpenApi;
using Scalar.AspNetCore;

namespace FinancialTransfer.WebAPI.Extensions;

public static class OpenApiExtensions
{
    public static IServiceCollection AddApiDocumentation(this IServiceCollection services)
    {
        services.AddOpenApi(options =>
        {
            options.AddDocumentTransformer<BearerSecuritySchemeTransformer>();
            options.AddDocumentTransformer<NullableEnumTransformer>();
        });
        return services;
    }

    public static WebApplication MapApiDocumentation(this WebApplication app)
    {
        if (app.Configuration.GetValue<bool>("Docs:Enabled"))
        {
            app.MapOpenApi();
            app.MapScalarApiReference();
        }

        return app;
    }
}
