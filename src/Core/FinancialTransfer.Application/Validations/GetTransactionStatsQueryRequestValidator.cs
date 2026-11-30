using FinancialTransfer.Application.Features.Queries.GetTransactionStats;
using FinancialTransfer.Application.Options;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Application.Validations;

public sealed class GetTransactionStatsQueryRequestValidator : AbstractValidator<GetTransactionStatsQueryRequest>
{
    public GetTransactionStatsQueryRequestValidator(IOptions<ReportingOptions> options)
    {
        this.AddReportRangeRules(x => x.From, x => x.To, options.Value);
    }
}
