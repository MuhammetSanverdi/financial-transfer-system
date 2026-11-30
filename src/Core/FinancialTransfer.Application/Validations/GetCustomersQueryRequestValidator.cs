using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Queries.GetCustomers;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class GetCustomersQueryRequestValidator : AbstractValidator<GetCustomersQueryRequest>
{
    public GetCustomersQueryRequestValidator()
    {
        // Upper bound keeps the OFFSET from overflowing int.
        RuleFor(x => x.Page).InclusiveBetween(1, 1_000_000).WithMessage(ValidationMessages.PageInvalid);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100).WithMessage(ValidationMessages.PageSizeInvalid);
        RuleFor(x => x.Search).MaximumLength(100).WithMessage(ValidationMessages.SearchTooLong);
    }
}
