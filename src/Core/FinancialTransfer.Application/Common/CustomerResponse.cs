namespace FinancialTransfer.Application.Common;

public sealed record CustomerResponse(Guid Id, string FirstName, string LastName, string IdentityNumber, string Email, string PhoneNumber, DateTime CreatedAt, IReadOnlyList<AccountResponse> Accounts);
