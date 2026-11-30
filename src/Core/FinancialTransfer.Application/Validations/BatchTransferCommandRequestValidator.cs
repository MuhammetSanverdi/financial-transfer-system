using System.Globalization;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.BatchTransfer;
using FinancialTransfer.Application.Options;
using FinancialTransfer.Domain.Services;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Application.Validations;

public sealed class BatchTransferCommandRequestValidator : AbstractValidator<BatchTransferCommandRequest>
{
    public BatchTransferCommandRequestValidator(IOptions<TransactionOptions> options)
    {
        var maxBatchSize = options.Value.MaxBatchSize;
        var sizeMessage = string.Format(CultureInfo.InvariantCulture, ValidationMessages.BatchSizeInvalid, maxBatchSize);

        RuleFor(x => x.Items).Cascade(CascadeMode.Stop)
            .NotNull().WithMessage(sizeMessage)
            .Must(items => items.Count >= 1 && items.Count <= maxBatchSize).WithMessage(sizeMessage)
            .Must(HaveDistinctTargets).WithMessage(ValidationMessages.DuplicateBatchTarget);

        RuleForEach(x => x.Items).NotNull().WithMessage(ValidationMessages.BatchItemRequired).ChildRules(item =>
        {
            item.RuleFor(i => i.TargetAccountNumber).Must(AccountNumberGenerator.IsValid).WithMessage(ValidationMessages.AccountNumberInvalid);
            item.RuleFor(i => i.Amount).Amount(options.Value.MaxAmount);
        });

        RuleFor(x => x.Description).Description();
        RuleFor(x => x.IdempotencyKey).IdempotencyKey();
    }

    // Null items are reported by the item rule.
    private static bool HaveDistinctTargets(IReadOnlyList<BatchTransferItem> items)
    {
        var numbers = items.Where(i => i is not null).Select(i => i.TargetAccountNumber).ToList();
        return numbers.Distinct().Count() == numbers.Count;
    }
}
