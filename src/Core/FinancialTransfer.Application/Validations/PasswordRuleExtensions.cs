using FinancialTransfer.Application.Constants;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public static class PasswordRuleExtensions
{
    // Mirrors the Identity password options so the client gets field-level errors before Identity is called.
    public static IRuleBuilderOptions<T, string> Password<T>(this IRuleBuilder<T, string> rule) => rule
        .MinimumLength(PasswordRules.MinLength).WithMessage(ValidationMessages.PasswordTooShort)
        .Matches("[A-Z]").WithMessage(ValidationMessages.PasswordUppercase)
        .Matches("[a-z]").WithMessage(ValidationMessages.PasswordLowercase)
        .Matches("[0-9]").WithMessage(ValidationMessages.PasswordDigit)
        .Matches("[^a-zA-Z0-9]").WithMessage(ValidationMessages.PasswordSymbol);
}
