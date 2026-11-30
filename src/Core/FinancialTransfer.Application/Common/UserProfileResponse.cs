namespace FinancialTransfer.Application.Common;

public sealed record UserProfileResponse(Guid UserId, string Email, string Role, Guid? CustomerId, string? FullName);
