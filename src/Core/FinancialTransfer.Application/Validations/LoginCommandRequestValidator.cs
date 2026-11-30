using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.Login;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class LoginCommandRequestValidator : AbstractValidator<LoginCommandRequest>
{
    public LoginCommandRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage(ValidationMessages.EmailRequired)
            .EmailAddress().WithMessage(ValidationMessages.EmailInvalid);
        RuleFor(x => x.Password).NotEmpty().WithMessage(ValidationMessages.PasswordRequired);
    }
}
