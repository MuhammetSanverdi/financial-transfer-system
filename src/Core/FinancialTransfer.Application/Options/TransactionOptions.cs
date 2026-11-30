using System.ComponentModel.DataAnnotations;

namespace FinancialTransfer.Application.Options;

public sealed class TransactionOptions
{
    public const string SectionName = "Transactions";

    [Range(0.01, 1_000_000_000)]
    public decimal MaxAmount { get; set; } = 1_000_000m;

    [Range(1, 1000)]
    public int MaxBatchSize { get; set; } = 100;
}
