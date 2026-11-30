using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace FinancialTransfer.WebAPI.OpenApi;

// A nullable enum property leaks "null" into the shared enum schema; nullability is already on the property (oneOf null).
public sealed class NullableEnumTransformer : IOpenApiDocumentTransformer
{
    public Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        foreach (var schema in document.Components?.Schemas?.Values ?? [])
        {
            if (schema is OpenApiSchema { Enum: { } values })
            {
                for (var i = values.Count - 1; i >= 0; i--)
                {
                    if (values[i] is null)
                    {
                        values.RemoveAt(i);
                    }
                }
            }
        }

        return Task.CompletedTask;
    }
}
