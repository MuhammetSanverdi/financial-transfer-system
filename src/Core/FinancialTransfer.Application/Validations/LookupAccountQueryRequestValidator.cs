using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Queries.LookupAccount;
using FinancialTransfer.Domain.Services;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class LookupAccountQueryRequestValidator : AbstractValidator<LookupAccountQueryRequest>
{
    public LookupAccountQueryRequestValidator()
    {
        RuleFor(x => x.AccountNumber).Must(AccountNumberGenerator.IsValid).WithMessage(ValidationMessages.AccountNumberInvalid);
    }
}
