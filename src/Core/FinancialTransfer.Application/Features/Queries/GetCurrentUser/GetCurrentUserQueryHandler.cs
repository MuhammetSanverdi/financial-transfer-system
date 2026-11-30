using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.Application.Features.Queries.GetCurrentUser;

public sealed class GetCurrentUserQueryHandler(
    ICurrentUserService currentUser,
    IIdentityService identityService,
    IUnitOfWork unitOfWork) : IQueryHandler<GetCurrentUserQueryRequest, IDataResult<UserProfileResponse>>
{
    public async Task<IDataResult<UserProfileResponse>> HandleAsync(GetCurrentUserQueryRequest query, CancellationToken cancellationToken)
    {
        if (await identityService.FindWithRoleAsync(currentUser.UserId, cancellationToken) is not { } userWithRole)
        {
            return new ErrorDataResult<UserProfileResponse>(ErrorType.NotFound, ResponseMessages.UserNotFound);
        }

        var (user, role) = userWithRole;
        var customer = user.CustomerId is { } customerId
            ? await unitOfWork.GetReadRepository<Customer>().GetByIdAsync(customerId, cancellationToken: cancellationToken)
            : null;
        return new SuccessDataResult<UserProfileResponse>(
            new UserProfileResponse(user.Id, user.Email!, role, user.CustomerId, customer?.FullName));
    }
}
