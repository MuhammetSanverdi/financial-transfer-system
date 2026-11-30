using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FinancialTransfer.Persistence.Configurations;

public sealed class AppUserConfiguration : IEntityTypeConfiguration<AppUser>
{
    public void Configure(EntityTypeBuilder<AppUser> builder)
    {
        // The 1:1 FK lives on customers.app_user_id; AppUser.CustomerId is a plain lookup column (no circular FK)
        builder.HasOne<Customer>()
            .WithOne()
            .HasForeignKey<Customer>(c => c.AppUserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
