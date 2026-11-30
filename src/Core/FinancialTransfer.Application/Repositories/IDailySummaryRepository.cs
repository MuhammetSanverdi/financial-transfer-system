using FinancialTransfer.Application.Common;

namespace FinancialTransfer.Application.Repositories;

public interface IDailySummaryRepository
{
    // Executes immediately as INSERT ... ON CONFLICT DO UPDATE (adds to the existing row), not on the next SaveAsync.
    Task UpsertAsync(AccountDailySummaryDelta delta, CancellationToken cancellationToken);
}
