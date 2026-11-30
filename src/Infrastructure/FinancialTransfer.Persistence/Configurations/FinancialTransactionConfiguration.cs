using FinancialTransfer.Domain.Concrete;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FinancialTransfer.Persistence.Configurations;

public sealed class FinancialTransactionConfiguration : IEntityTypeConfiguration<FinancialTransaction>
{
    public void Configure(EntityTypeBuilder<FinancialTransaction> builder)
    {
        builder.ToTable(t => t.HasCheckConstraint("ck_financial_transactions_amount_positive", "amount > 0"));
        builder.HasKey(t => t.Id);

        builder.Property(t => t.TransactionNumber).HasMaxLength(20).IsRequired();
        builder.Property(t => t.Amount).HasPrecision(19, 4);
        builder.Property(t => t.Currency).HasConversion<string>().HasMaxLength(3);
        builder.Property(t => t.Description).HasMaxLength(250);
        builder.Property(t => t.IdempotencyKey).HasMaxLength(64);
        builder.Property(t => t.RequestHash).HasMaxLength(64).IsRequired();

        builder.HasIndex(t => t.TransactionNumber).IsUnique();
        builder.HasIndex(t => new { t.InitiatedByUserId, t.IdempotencyKey })
            .IsUnique()
            .HasFilter("idempotency_key IS NOT NULL")
            .HasDatabaseName("ux_financial_transactions_user_idempotency_key");

        // Account history keyset (UNION ALL of source and target branches) and amount sort
        builder.HasIndex(t => new { t.SourceAccountId, t.CreatedAt, t.Id });
        builder.HasIndex(t => new { t.TargetAccountId, t.CreatedAt, t.Id });
        builder.HasIndex(t => new { t.SourceAccountId, t.Amount, t.Id });
        builder.HasIndex(t => new { t.TargetAccountId, t.Amount, t.Id });
        // Admin lists and stats
        builder.HasIndex(t => new { t.CreatedAt, t.Id });
        builder.HasIndex(t => new { t.Status, t.CreatedAt });
        builder.HasIndex(t => new { t.Type, t.CreatedAt });

        builder.HasOne<Account>().WithMany().HasForeignKey(t => t.SourceAccountId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Account>().WithMany().HasForeignKey(t => t.TargetAccountId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<TransferBatch>().WithMany().HasForeignKey(t => t.BatchId).OnDelete(DeleteBehavior.Restrict);
    }
}
