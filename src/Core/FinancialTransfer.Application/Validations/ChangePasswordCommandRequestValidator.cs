using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.ChangePassword;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class ChangePasswordCommandRequestValidator : AbstractValidator<ChangePasswordCommandRequest>
{
    public ChangePasswordCommandRequestValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithMessage(ValidationMessages.CurrentPasswordRequired);

        RuleFor(x => x.NewPassword)
            .NotEmpty().WithMessage(ValidationMessages.NewPasswordRequired)
            .Password()
            .NotEqual(x => x.CurrentPassword).WithMessage(ValidationMessages.NewPasswordSameAsCurrent);
    }
}
