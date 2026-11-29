using Microsoft.AspNetCore.Identity;

namespace FinancialTransfer.Domain.Concrete.Identity;

public class AppUser : IdentityUser<Guid>
{
    public bool MustChangePassword { get; set; }
    public Guid? CustomerId { get; set; }
}
