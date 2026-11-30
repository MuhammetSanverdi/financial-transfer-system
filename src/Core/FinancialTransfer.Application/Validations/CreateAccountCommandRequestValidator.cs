using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.CreateAccount;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class CreateAccountCommandRequestValidator : AbstractValidator<CreateAccountCommandRequest>
{
    public CreateAccountCommandRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage(ValidationMessages.AccountNameLength).MaximumLength(100).WithMessage(ValidationMessages.AccountNameLength);
        RuleFor(x => x.Currency).IsInEnum().WithMessage(ValidationMessages.CurrencyInvalid);
    }
}
