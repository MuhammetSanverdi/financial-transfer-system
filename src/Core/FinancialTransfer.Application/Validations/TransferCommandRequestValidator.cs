using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.Transfer;
using FinancialTransfer.Application.Options;
using FinancialTransfer.Domain.Services;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Application.Validations;

public sealed class TransferCommandRequestValidator : AbstractValidator<TransferCommandRequest>
{
    public TransferCommandRequestValidator(IOptions<TransactionOptions> options)
    {
        RuleFor(x => x.TargetAccountNumber).Must(AccountNumberGenerator.IsValid).WithMessage(ValidationMessages.AccountNumberInvalid);
        RuleFor(x => x.Amount).Amount(options.Value.MaxAmount);
        RuleFor(x => x.Description).Description();
        RuleFor(x => x.IdempotencyKey).IdempotencyKey();
    }
}
