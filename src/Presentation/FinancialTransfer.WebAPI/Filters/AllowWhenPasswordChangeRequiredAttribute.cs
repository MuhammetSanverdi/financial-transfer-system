namespace FinancialTransfer.WebAPI.Filters;

// Marks actions a user with a temporary password may still call.
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class AllowWhenPasswordChangeRequiredAttribute : Attribute;
