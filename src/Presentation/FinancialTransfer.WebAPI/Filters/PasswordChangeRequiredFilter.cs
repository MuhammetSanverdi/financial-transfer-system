using FinancialTransfer.Application.Constants;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace FinancialTransfer.WebAPI.Filters;

// Global filter: a token issued for a temporary password only opens the endpoints marked with the attribute.
public sealed class PasswordChangeRequiredFilter : IAuthorizationFilter
{
    public const string ErrorCode = "passwordChangeRequired";

    public void OnAuthorization(AuthorizationFilterContext context)
    {
        var mustChange = context.HttpContext.User.FindFirst(AuthClaimTypes.PasswordChangeRequired)?.Value == "true";
        var metadata = context.ActionDescriptor.EndpointMetadata;
        if (!mustChange || metadata.OfType<IAllowAnonymous>().Any() || metadata.OfType<AllowWhenPasswordChangeRequiredAttribute>().Any())
        {
            return;
        }

        var problem = ResultHttpMapper.CreateProblemDetails(StatusCodes.Status403Forbidden, ResponseMessages.PasswordChangeRequired, context.HttpContext);
        problem.Extensions["code"] = ErrorCode;
        context.Result = new ObjectResult(problem)
        {
            StatusCode = StatusCodes.Status403Forbidden,
            ContentTypes = { "application/problem+json" }
        };
    }
}
