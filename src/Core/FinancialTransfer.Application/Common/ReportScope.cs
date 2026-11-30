namespace FinancialTransfer.Application.Common;

// Both null means system-wide (admin only).
public sealed record ReportScope(Guid? AccountId, Guid? CustomerId)
{
    public bool IsSystemWide => AccountId is null && CustomerId is null;
}
