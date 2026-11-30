using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

// Shared by the history, admin list and export queries through SetValidator.
public sealed class TransactionHistoryFilterValidator : AbstractValidator<TransactionHistoryFilter>
{
    public TransactionHistoryFilterValidator()
    {
        RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From).When(x => x.From is not null && x.To is not null)
            .WithMessage(ValidationMessages.DateRangeInvalid);
        RuleFor(x => x.MinAmount).GreaterThanOrEqualTo(0m).WithMessage(ValidationMessages.AmountNegative);
        RuleFor(x => x.MaxAmount).GreaterThanOrEqualTo(0m).WithMessage(ValidationMessages.AmountNegative);
        RuleFor(x => x.MaxAmount).GreaterThanOrEqualTo(x => x.MinAmount).When(x => x.MinAmount is not null && x.MaxAmount is not null)
            .WithMessage(ValidationMessages.AmountRangeInvalid);
        RuleFor(x => x.Type).IsInEnum().WithMessage(ValidationMessages.FilterValueInvalid);
        RuleFor(x => x.Status).IsInEnum().WithMessage(ValidationMessages.FilterValueInvalid);
        RuleFor(x => x.SortBy).IsInEnum().WithMessage(ValidationMessages.FilterValueInvalid);
        RuleFor(x => x.SortDirection).IsInEnum().WithMessage(ValidationMessages.FilterValueInvalid);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100).WithMessage(ValidationMessages.PageSizeInvalid);
        RuleFor(x => x.Cursor).Must(MatchSort).When(x => x.Cursor is not null).WithMessage(ValidationMessages.InvalidCursor);
    }

    // A cursor is a position in one specific ordering; reusing it under another sort would skip or repeat rows.
    private static bool MatchSort(TransactionHistoryFilter filter, string? value) =>
        HistoryCursor.TryDecode(value!, out var cursor)
        && cursor!.SortBy == filter.SortBy
        && cursor.SortDirection == filter.SortDirection;
}
