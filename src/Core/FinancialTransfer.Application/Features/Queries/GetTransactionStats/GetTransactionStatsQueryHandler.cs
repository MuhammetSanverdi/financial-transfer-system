using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;

namespace FinancialTransfer.Application.Features.Queries.GetTransactionStats;

public sealed class GetTransactionStatsQueryHandler(IReportRepository reports, ReportScopeResolver scopeResolver)
    : IQueryHandler<GetTransactionStatsQueryRequest, IDataResult<TransactionStatsResponse>>
{
    public async Task<IDataResult<TransactionStatsResponse>> HandleAsync(GetTransactionStatsQueryRequest query, CancellationToken cancellationToken)
    {
        if (await scopeResolver.ResolveAsync(query.AccountId, query.CustomerId, cancellationToken) is not { } scope)
        {
            return new ErrorDataResult<TransactionStatsResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        var byType = await reports.GetTransactionStatsAsync(scope, query.From, query.To, cancellationToken);
        var completed = byType.Sum(t => t.CompletedCount);
        var failed = byType.Sum(t => t.FailedCount);
        var successRate = completed + failed == 0 ? 0m : Math.Round((decimal)completed / (completed + failed), 4);

        return new SuccessDataResult<TransactionStatsResponse>(new TransactionStatsResponse(byType, completed, failed, successRate));
    }
}
