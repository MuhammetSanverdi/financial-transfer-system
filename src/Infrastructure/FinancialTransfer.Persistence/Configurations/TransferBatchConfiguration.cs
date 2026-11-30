using FinancialTransfer.Domain.Concrete;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FinancialTransfer.Persistence.Configurations;

public sealed class TransferBatchConfiguration : IEntityTypeConfiguration<TransferBatch>
{
    public void Configure(EntityTypeBuilder<TransferBatch> builder)
    {
        builder.HasKey(b => b.Id);

        builder.Property(b => b.TotalAmount).HasPrecision(19, 4);
        builder.Property(b => b.FailureReason).HasMaxLength(250);
        builder.Property(b => b.IdempotencyKey).HasMaxLength(64).IsRequired();
        builder.Property(b => b.RequestHash).HasMaxLength(64).IsRequired();

        builder.HasIndex(b => new { b.InitiatedByUserId, b.IdempotencyKey })
            .IsUnique()
            .HasDatabaseName("ux_transfer_batches_user_idempotency_key");

        builder.HasOne<Account>().WithMany().HasForeignKey(b => b.SourceAccountId).OnDelete(DeleteBehavior.Restrict);
    }
}
