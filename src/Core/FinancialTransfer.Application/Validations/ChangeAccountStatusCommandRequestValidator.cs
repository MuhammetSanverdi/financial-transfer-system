using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.ChangeAccountStatus;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class ChangeAccountStatusCommandRequestValidator : AbstractValidator<ChangeAccountStatusCommandRequest>
{
    public ChangeAccountStatusCommandRequestValidator()
    {
        RuleFor(x => x.Status).IsInEnum().WithMessage(ValidationMessages.AccountStatusInvalid);
    }
}
