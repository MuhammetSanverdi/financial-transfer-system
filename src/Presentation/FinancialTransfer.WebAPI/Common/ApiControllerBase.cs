using FinancialTransfer.Application.Results;
using IResult = FinancialTransfer.Application.Results.IResult;
using Microsoft.AspNetCore.Mvc;

namespace FinancialTransfer.WebAPI.Common;

[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    private const string ProblemContentType = "application/problem+json";

    protected IActionResult ToActionResult(IResult result, int successStatusCode = StatusCodes.Status200OK) =>
        result.IsSuccess
            ? new ObjectResult(result) { StatusCode = successStatusCode }
            : ToProblem(result);

    protected IActionResult ToCreatedResult<T>(IDataResult<T> result, string? location = null)
    {
        if (!result.IsSuccess)
        {
            return ToProblem(result);
        }

        return location is null
            ? new ObjectResult(result) { StatusCode = StatusCodes.Status201Created }
            : Created(location, result);
    }

    private ObjectResult ToProblem(IResult result)
    {
        var problem = ResultHttpMapper.ToProblemDetails(result, HttpContext);
        return new ObjectResult(problem)
        {
            StatusCode = problem.Status,
            ContentTypes = { ProblemContentType }
        };
    }
}
