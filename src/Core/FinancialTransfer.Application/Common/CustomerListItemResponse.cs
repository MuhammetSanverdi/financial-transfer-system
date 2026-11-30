namespace FinancialTransfer.Application.Common;

public sealed record CustomerListItemResponse(Guid Id, string FullName, string Email, string PhoneNumber, int AccountCount, DateTime CreatedAt);
