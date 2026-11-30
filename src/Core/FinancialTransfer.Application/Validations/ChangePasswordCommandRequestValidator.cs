using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.ChangePassword;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

// Mirrors the Identity password options so the client gets field-level errors before Identity is called.
public sealed class ChangePasswordCommandRequestValidator : AbstractValidator<ChangePasswordCommandRequest>
{
    public ChangePasswordCommandRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithMessage(ValidationMessages.CurrentPasswordRequired);

        RuleFor(x => x.NewPassword)
            .NotEmpty().WithMessage(ValidationMessages.NewPasswordRequired)
            .MinimumLength(PasswordRules.MinLength).WithMessage(ValidationMessages.NewPasswordTooShort)
            .Matches("[A-Z]").WithMessage(ValidationMessages.NewPasswordUppercase)
            .Matches("[a-z]").WithMessage(ValidationMessages.NewPasswordLowercase)
            .Matches("[0-9]").WithMessage(ValidationMessages.NewPasswordDigit)
            .Matches("[^a-zA-Z0-9]").WithMessage(ValidationMessages.NewPasswordSymbol)
            .NotEqual(x => x.CurrentPassword).WithMessage(ValidationMessages.NewPasswordSameAsCurrent);
    }
}
