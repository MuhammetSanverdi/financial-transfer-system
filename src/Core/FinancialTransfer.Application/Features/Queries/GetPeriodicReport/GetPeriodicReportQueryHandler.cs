using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;

namespace FinancialTransfer.Application.Features.Queries.GetPeriodicReport;

public sealed class GetPeriodicReportQueryHandler(IReportRepository reports, ReportScopeResolver scopeResolver)
    : IQueryHandler<GetPeriodicReportQueryRequest, IDataResult<IReadOnlyList<PeriodicReportItem>>>
{
    public async Task<IDataResult<IReadOnlyList<PeriodicReportItem>>> HandleAsync(GetPeriodicReportQueryRequest query,
        CancellationToken cancellationToken)
    {
        if (await scopeResolver.ResolveAsync(query.AccountId, query.CustomerId, cancellationToken) is not { } scope)
        {
            return new ErrorDataResult<IReadOnlyList<PeriodicReportItem>>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        var items = await reports.GetPeriodicAsync(scope, query.Period, query.From, query.To, cancellationToken);
        return new SuccessDataResult<IReadOnlyList<PeriodicReportItem>>(items);
    }
}
