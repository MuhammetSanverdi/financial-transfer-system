using System.ComponentModel.DataAnnotations;

namespace FinancialTransfer.Application.Options;

public sealed class ReportingOptions
{
    public const string SectionName = "Reporting";

    [Required]
    public string TimeZone { get; set; } = "Europe/Istanbul";

    [Range(1, 3660)]
    public int MaxRangeDays { get; set; } = 366;
}
