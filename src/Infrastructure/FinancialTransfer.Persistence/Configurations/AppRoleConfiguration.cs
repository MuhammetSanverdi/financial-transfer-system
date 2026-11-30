using FinancialTransfer.Domain.Concrete.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FinancialTransfer.Persistence.Configurations;

public sealed class AppRoleConfiguration : IEntityTypeConfiguration<AppRole>
{
    // Fixed values: HasData must be deterministic, or every build would produce a model change.
    public void Configure(EntityTypeBuilder<AppRole> builder)
    {
        builder.HasData(
            new AppRole
            {
                Id = Guid.Parse("019ad5a0-0000-7000-8000-000000000001"),
                Name = RoleNames.Admin,
                NormalizedName = RoleNames.Admin.ToUpperInvariant(),
                ConcurrencyStamp = "a1f0c3d2-0000-4000-8000-000000000001"
            },
            new AppRole
            {
                Id = Guid.Parse("019ad5a0-0000-7000-8000-000000000002"),
                Name = RoleNames.Customer,
                NormalizedName = RoleNames.Customer.ToUpperInvariant(),
                ConcurrencyStamp = "a1f0c3d2-0000-4000-8000-000000000002"
            });
    }
}
