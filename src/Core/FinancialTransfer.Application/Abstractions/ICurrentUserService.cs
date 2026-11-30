namespace FinancialTransfer.Application.Abstractions;

public interface ICurrentUserService
{
    Guid UserId { get; }
    Guid? CustomerId { get; }
    bool IsAdmin { get; }
    bool IsAuthenticated { get; }
}
