using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Queries.GetSummaryReport;

public sealed record SummaryReportResponse(IReadOnlyList<CurrencySummary> Currencies);

public sealed record CurrencySummary(Currency Currency, decimal TotalIn, decimal TotalOut, decimal InternalTransferVolume, decimal Net);
