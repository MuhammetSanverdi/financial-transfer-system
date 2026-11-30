using FinancialTransfer.Application.Features.Commands.Deposit;
using FinancialTransfer.Application.Options;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Application.Validations;

public sealed class DepositCommandRequestValidator : AbstractValidator<DepositCommandRequest>
{
    public DepositCommandRequestValidator(IOptions<TransactionOptions> options)
    {
        RuleFor(x => x.Amount).Amount(options.Value.MaxAmount);
        RuleFor(x => x.Description).Description();
        RuleFor(x => x.IdempotencyKey).IdempotencyKey();
    }
}
