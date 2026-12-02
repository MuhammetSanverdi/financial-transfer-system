using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Queries.GetTransferBatches;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class GetTransferBatchesQueryRequestValidator : AbstractValidator<GetTransferBatchesQueryRequest>
{
    public GetTransferBatchesQueryRequestValidator()
    {
        RuleFor(x => x.Status).IsInEnum().WithMessage(ValidationMessages.FilterValueInvalid);
        RuleFor(x => x.Page).InclusiveBetween(1, 1_000_000).WithMessage(ValidationMessages.PageInvalid);
        RuleFor(x => x.PageSize).InclusiveBetween(1, 100).WithMessage(ValidationMessages.PageSizeInvalid);
    }
}
