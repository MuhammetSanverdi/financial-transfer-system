namespace FinancialTransfer.WebAPI.Common;

public static class AuthPolicies
{
    public const string AdminOnly = "AdminOnly";
    public const string CustomerOnly = "CustomerOnly";
    public const string AuthRateLimit = "auth";
    public const string LookupRateLimit = "lookup";
    public const string MoneyRateLimit = "money";
}
