using FinancialTransfer.Application.Options;
using FinancialTransfer.Infrastructure.Services;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.UnitTests.Infrastructure;

public sealed class BusinessCalendarTests
{
    private readonly BusinessCalendar _calendar = new(Options.Create(new ReportingOptions { TimeZone = "Europe/Istanbul" }));

    [Fact]
    public void BusinessCalendar_UtcLateEvening_ReturnsNextIstanbulDate() =>
        _calendar.GetBusinessDate(new DateTime(2026, 11, 29, 21, 30, 0, DateTimeKind.Utc))
            .ShouldBe(new DateOnly(2026, 11, 30));

    [Fact]
    public void BusinessCalendar_StartOfDayUtc_IsMidnightIstanbul() =>
        _calendar.StartOfDayUtc(new DateOnly(2026, 11, 30))
            .ShouldBe(new DateTime(2026, 11, 29, 21, 0, 0, DateTimeKind.Utc));
}
