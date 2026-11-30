using FinancialTransfer.Application.Constants;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public static class MoneyRuleExtensions
{
    public const int DescriptionMaxLength = 250;

    // The API accepts at most 2 fraction digits; rounding must not change the value (0.001 is rejected).
    public static IRuleBuilderOptions<T, decimal> Amount<T>(this IRuleBuilder<T, decimal> rule, decimal maxAmount) => rule
        .GreaterThan(0m).WithMessage(ValidationMessages.AmountPositive)
        .LessThanOrEqualTo(maxAmount).WithMessage(ValidationMessages.AmountTooLarge)
        .Must(amount => amount == Math.Round(amount, 2)).WithMessage(ValidationMessages.AmountPrecision);

    public static IRuleBuilderOptions<T, string?> Description<T>(this IRuleBuilder<T, string?> rule) => rule
        .MaximumLength(DescriptionMaxLength).WithMessage(ValidationMessages.DescriptionTooLong);

    public static IRuleBuilderOptions<T, string> IdempotencyKey<T>(this IRuleBuilder<T, string> rule) => rule
        .Must(key => Guid.TryParse(key, out _)).WithMessage(ValidationMessages.IdempotencyKeyInvalid);
}
