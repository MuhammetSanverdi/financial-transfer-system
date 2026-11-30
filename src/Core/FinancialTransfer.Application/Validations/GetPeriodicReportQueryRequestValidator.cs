using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Queries.GetPeriodicReport;
using FinancialTransfer.Application.Options;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Application.Validations;

public sealed class GetPeriodicReportQueryRequestValidator : AbstractValidator<GetPeriodicReportQueryRequest>
{
    public GetPeriodicReportQueryRequestValidator(IOptions<ReportingOptions> options)
    {
        RuleFor(x => x.Period).IsInEnum().WithMessage(ValidationMessages.ReportPeriodInvalid);
        this.AddReportRangeRules(x => x.From, x => x.To, options.Value);
    }
}
