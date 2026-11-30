using FinancialTransfer.Application.Common;

namespace FinancialTransfer.Application.Repositories;

public interface ICustomerRepository
{
    Task<bool> ExistsByIdentityNumberOrEmailAsync(string identityNumber, string email, Guid? excludeId, CancellationToken cancellationToken);

    // Case-insensitive prefix match on name, email and identity number.
    Task<PagedResponse<CustomerListItemResponse>> SearchAsync(string? search, int page, int pageSize, CancellationToken cancellationToken);

    Task<CustomerResponse?> GetDetailAsync(Guid id, CancellationToken cancellationToken);
}
