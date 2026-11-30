namespace FinancialTransfer.Application.Constants;

// Short JWT claim names; inbound claim mapping is disabled so they arrive unchanged.
public static class AuthClaimTypes
{
    public const string Subject = "sub";
    public const string Email = "email";
    public const string Role = "role";
    public const string CustomerId = "customer_id";
    public const string PasswordChangeRequired = "pwd_change";
}
