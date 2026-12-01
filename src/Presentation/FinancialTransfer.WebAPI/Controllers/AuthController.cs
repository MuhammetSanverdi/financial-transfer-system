using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Commands.ChangePassword;
using FinancialTransfer.Application.Features.Commands.Login;
using FinancialTransfer.Application.Features.Commands.Logout;
using FinancialTransfer.Application.Features.Commands.RefreshToken;
using FinancialTransfer.Application.Features.Queries.GetCurrentUser;
using FinancialTransfer.Application.Results;
using FinancialTransfer.WebAPI.Common;
using FinancialTransfer.WebAPI.Filters;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using IResult = FinancialTransfer.Application.Results.IResult;

namespace FinancialTransfer.WebAPI.Controllers;

[Route("api/auth")]
public sealed class AuthController : ApiControllerBase
{
    public const string RefreshCookieName = "ft_refresh";
    private const string RefreshCookiePath = "/api/auth";

    /// <summary>Signs in with email and password; returns an access token and sets the refresh cookie.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthPolicies.AuthRateLimit)]
    [ProducesResponseType<SuccessDataResult<LoginCommandResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> LoginAsync(
        LoginCommandRequest request,
        [FromServices] ICommandHandler<LoginCommandRequest, IDataResult<LoginCommandResponse>> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(request, cancellationToken);
        return WithRefreshCookie(result);
    }

    /// <summary>Rotates the refresh cookie and returns a new access token.</summary>
    [HttpPost("refresh")]
    [AllowAnonymous]
    [EnableRateLimiting(AuthPolicies.AuthRateLimit)]
    [ProducesResponseType<SuccessDataResult<LoginCommandResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> RefreshAsync(
        [FromServices] ICommandHandler<RefreshTokenCommandRequest, IDataResult<LoginCommandResponse>> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(new RefreshTokenCommandRequest(Request.Cookies[RefreshCookieName]), cancellationToken);
        return WithRefreshCookie(result);
    }

    /// <summary>Revokes the refresh token in the cookie and clears the cookie.</summary>
    [HttpPost("logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> LogoutAsync(
        [FromServices] ICommandHandler<LogoutCommandRequest, IResult> handler,
        CancellationToken cancellationToken)
    {
        await handler.HandleAsync(new LogoutCommandRequest(Request.Cookies[RefreshCookieName]), cancellationToken);
        DeleteRefreshCookie();
        return NoContent();
    }

    /// <summary>Changes the password of the current user and returns fresh tokens.</summary>
    [HttpPost("change-password")]
    [AllowWhenPasswordChangeRequired]
    [EnableRateLimiting(AuthPolicies.AuthRateLimit)]
    [ProducesResponseType<SuccessDataResult<LoginCommandResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ChangePasswordAsync(
        ChangePasswordCommandRequest request,
        [FromServices] ICommandHandler<ChangePasswordCommandRequest, IDataResult<LoginCommandResponse>> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(request, cancellationToken);
        return WithRefreshCookie(result);
    }

    /// <summary>Returns the profile of the current user.</summary>
    [HttpGet("me")]
    [AllowWhenPasswordChangeRequired]
    [ProducesResponseType<SuccessDataResult<UserProfileResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> MeAsync(
        [FromServices] IQueryHandler<GetCurrentUserQueryRequest, IDataResult<UserProfileResponse>> handler,
        CancellationToken cancellationToken)
    {
        return ToActionResult(await handler.HandleAsync(new GetCurrentUserQueryRequest(), cancellationToken));
    }

    private IActionResult WithRefreshCookie(IDataResult<LoginCommandResponse> result)
    {
        if (result is { IsSuccess: true, Data: { } data })
        {
            Response.Cookies.Append(RefreshCookieName, data.RefreshToken, CreateCookieOptions(data.RefreshTokenExpiresAt));
        }
        else if (result.ErrorType == ErrorType.Unauthorized)
        {
            DeleteRefreshCookie();
        }

        return ToActionResult(result);
    }

    private void DeleteRefreshCookie() => Response.Cookies.Delete(RefreshCookieName, CreateCookieOptions(null));

    // Path-scoped so the browser sends the token only to the auth endpoints; Strict + HttpOnly against CSRF/XSS theft.
    // Secure follows the scheme (behind nginx via X-Forwarded-Proto): Safari drops Secure cookies on http://localhost.
    private CookieOptions CreateCookieOptions(DateTime? expiresAt) => new()
    {
        HttpOnly = true,
        Secure = Request.IsHttps,
        SameSite = SameSiteMode.Strict,
        Path = RefreshCookiePath,
        Expires = expiresAt
    };
}
