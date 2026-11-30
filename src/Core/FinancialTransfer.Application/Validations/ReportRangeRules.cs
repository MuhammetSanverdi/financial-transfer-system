using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Options;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public static class ReportRangeRules
{
    // Both bounds are inclusive business dates.
    public static void AddReportRangeRules<T>(this AbstractValidator<T> validator, Func<T, DateOnly> from, Func<T, DateOnly> to, ReportingOptions options)
    {
        validator.RuleFor(x => to(x)).GreaterThanOrEqualTo(x => from(x)).WithName("To").WithMessage(ValidationMessages.DateRangeInvalid);
        validator.RuleFor(x => to(x)).Must((x, t) => t.DayNumber - from(x).DayNumber + 1 <= options.MaxRangeDays)
            .When(x => to(x) >= from(x)).WithName("To")
            .WithMessage(string.Format(ValidationMessages.ReportRangeTooLong, options.MaxRangeDays));
    }
}
