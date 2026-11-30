using FinancialTransfer.Application.Features.Queries.GetAccountStatement;
using FinancialTransfer.Application.Options;
using FluentValidation;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Application.Validations;

public sealed class GetAccountStatementQueryRequestValidator : AbstractValidator<GetAccountStatementQueryRequest>
{
    public GetAccountStatementQueryRequestValidator(IOptions<ReportingOptions> options)
    {
        this.AddReportRangeRules(x => x.From, x => x.To, options.Value);
    }
}
