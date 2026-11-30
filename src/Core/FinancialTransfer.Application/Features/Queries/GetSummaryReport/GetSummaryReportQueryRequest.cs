using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetSummaryReport;

public sealed record GetSummaryReportQueryRequest(DateOnly From, DateOnly To, Guid? AccountId, Guid? CustomerId)
    : IQuery<IDataResult<SummaryReportResponse>>;
