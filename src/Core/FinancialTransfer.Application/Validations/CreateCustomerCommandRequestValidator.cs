using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.CreateCustomer;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class CreateCustomerCommandRequestValidator : AbstractValidator<CreateCustomerCommandRequest>
{
    public CreateCustomerCommandRequestValidator()
    {
        RuleFor(x => x.FirstName).NotEmpty().WithMessage(ValidationMessages.FirstNameLength).Length(2, 100).WithMessage(ValidationMessages.FirstNameLength);
        RuleFor(x => x.LastName).NotEmpty().WithMessage(ValidationMessages.LastNameLength).Length(2, 100).WithMessage(ValidationMessages.LastNameLength);
        RuleFor(x => x.IdentityNumber).NotEmpty().WithMessage(ValidationMessages.IdentityNumberInvalid).Matches(@"^\d{11}$").WithMessage(ValidationMessages.IdentityNumberInvalid);
        RuleFor(x => x.Email).NotEmpty().WithMessage(ValidationMessages.EmailRequired)
            .EmailAddress().WithMessage(ValidationMessages.EmailInvalid)
            .MaximumLength(256).WithMessage(ValidationMessages.EmailTooLong);
        RuleFor(x => x.PhoneNumber).NotEmpty().WithMessage(ValidationMessages.PhoneNumberInvalid).Matches(@"^\+?[1-9]\d{9,14}$").WithMessage(ValidationMessages.PhoneNumberInvalid);
        RuleFor(x => x.InitialPassword).NotEmpty().WithMessage(ValidationMessages.InitialPasswordRequired)
            .Password();
    }
}
