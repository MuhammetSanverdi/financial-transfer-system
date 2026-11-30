using FinancialTransfer.Domain.Concrete;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FinancialTransfer.Persistence.Configurations;

public sealed class LedgerEntryConfiguration : IEntityTypeConfiguration<LedgerEntry>
{
    public void Configure(EntityTypeBuilder<LedgerEntry> builder)
    {
        builder.ToTable(t => t.HasCheckConstraint("ck_ledger_entries_amount_positive", "amount > 0"));
        builder.HasKey(e => e.Id);

        builder.Property(e => e.Amount).HasPrecision(19, 4);
        builder.Property(e => e.BalanceAfter).HasPrecision(19, 4);

        builder.Property(e => e.Sequence).UseIdentityAlwaysColumn();

        builder.HasIndex(e => new { e.AccountId, e.CreatedAt, e.Id });
        builder.HasIndex(e => new { e.AccountId, e.Sequence });
        builder.HasIndex(e => e.TransactionId);

        builder.HasOne<Account>().WithMany().HasForeignKey(e => e.AccountId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<FinancialTransaction>().WithMany().HasForeignKey(e => e.TransactionId).OnDelete(DeleteBehavior.Restrict);
    }
}
