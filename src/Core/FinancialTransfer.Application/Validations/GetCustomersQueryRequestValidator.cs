using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Queries.GetCustomers;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class GetCustomersQueryRequestValidator : AbstractValidator<GetCustomersQueryRequest>
{
    public GetCustomersQueryRequestValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1).WithMessage(ValidationMessages.PageInvalid);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100).WithMessage(ValidationMessages.PageSizeInvalid);
        RuleFor(x => x.Search).MaximumLength(100).WithMessage(ValidationMessages.SearchTooLong);
    }
}
