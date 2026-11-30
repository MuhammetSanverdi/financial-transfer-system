using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Queries.GetPeriodicReport;

public sealed record PeriodicReportItem(DateOnly PeriodStart, Currency Currency, decimal TotalIn, decimal TotalOut, int CompletedCount, int FailedCount);
