using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Common;

public sealed record TransactionHistoryFilter(DateOnly? From, DateOnly? To, TransactionType? Type, TransactionStatus? Status,
    decimal? MinAmount, decimal? MaxAmount, HistorySortBy SortBy = HistorySortBy.CreatedAt, SortDirection SortDirection = SortDirection.Desc,
    string? Cursor = null, int PageSize = TransactionHistoryFilter.DefaultPageSize)
{
    public const int DefaultPageSize = 20;

    // From/To are business dates; To is inclusive, so the range ends at the start of the next day.
    public (DateTime? FromUtc, DateTime? ToUtc) ToUtcRange(IBusinessCalendar calendar) =>
        (From is { } from ? calendar.StartOfDayUtc(from) : null,
         To is { } to ? calendar.StartOfDayUtc(to.AddDays(1)) : null);

    // The export streams every matching row, so paging input is dropped instead of validated.
    public TransactionHistoryFilter WithoutPaging() => this with { Cursor = null, PageSize = DefaultPageSize };
}
