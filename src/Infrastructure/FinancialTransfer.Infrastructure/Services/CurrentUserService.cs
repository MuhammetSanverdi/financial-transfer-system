using System.Security.Claims;
using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.AspNetCore.Http;

namespace FinancialTransfer.Infrastructure.Services;

public sealed class CurrentUserService(IHttpContextAccessor httpContextAccessor) : ICurrentUserService
{
    private ClaimsPrincipal? User => httpContextAccessor.HttpContext?.User;

    public bool IsAuthenticated => User?.Identity?.IsAuthenticated == true;

    public Guid UserId => Guid.TryParse(User?.FindFirstValue(AuthClaimTypes.Subject), out var id)
        ? id
        : throw new InvalidOperationException("No authenticated user.");

    public Guid? CustomerId => Guid.TryParse(User?.FindFirstValue(AuthClaimTypes.CustomerId), out var id) ? id : null;

    // Works because JwtBearer sets RoleClaimType = "role".
    public bool IsAdmin => User?.IsInRole(RoleNames.Admin) == true;
}
