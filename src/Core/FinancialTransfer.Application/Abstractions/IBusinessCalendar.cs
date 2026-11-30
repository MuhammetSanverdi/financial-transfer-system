namespace FinancialTransfer.Application.Abstractions;

public interface IBusinessCalendar
{
    DateOnly GetBusinessDate(DateTime utc);

    // The business day [start, next start) is a half-open UTC range.
    DateTime StartOfDayUtc(DateOnly date);
}
