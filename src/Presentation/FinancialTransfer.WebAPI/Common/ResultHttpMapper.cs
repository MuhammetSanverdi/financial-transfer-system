using System.Diagnostics;
using System.Text.Json;
using FinancialTransfer.Application.Results;
using IResult = FinancialTransfer.Application.Results.IResult;
using Microsoft.AspNetCore.Mvc;

namespace FinancialTransfer.WebAPI.Common;

public static class ResultHttpMapper
{
    public static int ToStatusCode(ErrorType errorType) => errorType switch
    {
        ErrorType.Validation => StatusCodes.Status400BadRequest,
        ErrorType.Unauthorized => StatusCodes.Status401Unauthorized,
        ErrorType.Forbidden => StatusCodes.Status403Forbidden,
        ErrorType.NotFound => StatusCodes.Status404NotFound,
        ErrorType.Conflict => StatusCodes.Status409Conflict,
        ErrorType.BusinessRule => StatusCodes.Status422UnprocessableEntity,
        _ => StatusCodes.Status500InternalServerError
    };

    public static ProblemDetails ToProblemDetails(IResult result, HttpContext httpContext)
    {
        var status = ToStatusCode(result.ErrorType);
        var problem = CreateProblemDetails(status, result.Message, httpContext);
        problem.Extensions["code"] = JsonNamingPolicy.CamelCase.ConvertName(result.ErrorType.ToString());

        if (result.Errors is { Count: > 0 })
        {
            problem.Extensions["errors"] = result.Errors;
        }

        // Failures may carry data (e.g. the existing transaction on a conflict)
        var data = result.GetType().GetProperty(nameof(IDataResult<object>.Data))?.GetValue(result);
        if (data is not null)
        {
            problem.Extensions["data"] = data;
        }

        return problem;
    }

    public static ProblemDetails CreateProblemDetails(int status, string? title, HttpContext httpContext)
    {
        var problem = new ProblemDetails
        {
            Title = title,
            Status = status,
            Type = $"https://httpstatuses.io/{status}"
        };
        problem.Extensions["traceId"] = Activity.Current?.Id ?? httpContext.TraceIdentifier;
        return problem;
    }
}
