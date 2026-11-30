using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record AccountLookupResponse(string AccountNumber, string MaskedHolderName, Currency Currency, bool IsActive);
