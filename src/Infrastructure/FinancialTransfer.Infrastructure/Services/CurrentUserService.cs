using System.Security.Claims;
using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.AspNetCore.Http;

namespace FinancialTransfer.Infrastructure.Services;

public sealed class CurrentUserService(IHttpContextAccessor httpContextAccessor) : ICurrentUserService
{
    public const string CustomerIdClaim = "customer_id";

    private ClaimsPrincipal? User => httpContextAccessor.HttpContext?.User;

    public bool IsAuthenticated => User?.Identity?.IsAuthenticated == true;

    public Guid UserId => Guid.TryParse(User?.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
        ? id
        : throw new InvalidOperationException("No authenticated user.");

    public Guid? CustomerId => Guid.TryParse(User?.FindFirstValue(CustomerIdClaim), out var id) ? id : null;

    public bool IsAdmin => User?.IsInRole(RoleNames.Admin) == true;
}
