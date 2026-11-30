using FinancialTransfer.Application.Features.Queries.GetSummaryReport;
using FinancialTransfer.Application.Options;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Application.Validations;

public sealed class GetSummaryReportQueryRequestValidator : AbstractValidator<GetSummaryReportQueryRequest>
{
    public GetSummaryReportQueryRequestValidator(IOptions<ReportingOptions> options)
    {
        this.AddReportRangeRules(x => x.From, x => x.To, options.Value);
    }
}
