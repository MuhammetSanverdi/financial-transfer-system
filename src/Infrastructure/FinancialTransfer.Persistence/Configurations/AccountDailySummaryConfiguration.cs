using FinancialTransfer.Domain.Concrete;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FinancialTransfer.Persistence.Configurations;

public sealed class AccountDailySummaryConfiguration : IEntityTypeConfiguration<AccountDailySummary>
{
    public void Configure(EntityTypeBuilder<AccountDailySummary> builder)
    {
        builder.HasKey(s => new { s.AccountId, s.Date, s.Type });

        builder.Property(s => s.Currency).HasConversion<string>().HasMaxLength(3);
        builder.Property(s => s.CompletedInAmount).HasPrecision(19, 4);
        builder.Property(s => s.CompletedOutAmount).HasPrecision(19, 4);
        builder.Property(s => s.FailedAmount).HasPrecision(19, 4);

        builder.HasOne<Account>().WithMany().HasForeignKey(s => s.AccountId).OnDelete(DeleteBehavior.Restrict);
    }
}
