using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Options;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.Infrastructure.Services;

public sealed class BusinessCalendar(IOptions<ReportingOptions> options) : IBusinessCalendar
{
    private readonly TimeZoneInfo _timeZone = TimeZoneInfo.FindSystemTimeZoneById(options.Value.TimeZone);

    public DateOnly GetBusinessDate(DateTime utc) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), _timeZone));

    public DateTime StartOfDayUtc(DateOnly date)
    {
        var local = DateTime.SpecifyKind(date.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(local, _timeZone);
    }
}
