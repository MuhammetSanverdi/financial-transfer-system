using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;

namespace FinancialTransfer.Application.Features.Queries.GetSummaryReport;

public sealed class GetSummaryReportQueryHandler(IReportRepository reports, ReportScopeResolver scopeResolver)
    : IQueryHandler<GetSummaryReportQueryRequest, IDataResult<SummaryReportResponse>>
{
    public async Task<IDataResult<SummaryReportResponse>> HandleAsync(GetSummaryReportQueryRequest query, CancellationToken cancellationToken)
    {
        if (await scopeResolver.ResolveAsync(query.AccountId, query.CustomerId, cancellationToken) is not { } scope)
        {
            return new ErrorDataResult<SummaryReportResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        var currencies = await reports.GetSummaryAsync(scope, query.From, query.To, cancellationToken);
        return new SuccessDataResult<SummaryReportResponse>(new SummaryReportResponse(currencies));
    }
}
