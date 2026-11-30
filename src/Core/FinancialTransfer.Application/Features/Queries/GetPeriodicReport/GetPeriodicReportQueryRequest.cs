using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Queries.GetPeriodicReport;

public sealed record GetPeriodicReportQueryRequest(ReportPeriod Period, DateOnly From, DateOnly To, Guid? AccountId, Guid? CustomerId)
    : IQuery<IDataResult<IReadOnlyList<PeriodicReportItem>>>;
