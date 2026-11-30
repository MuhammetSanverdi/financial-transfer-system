using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.Application.Features.Commands.UpdateCustomer;

public sealed class UpdateCustomerCommandHandler(
    ICustomerRepository customers,
    IIdentityService identityService,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider) : ICommandHandler<UpdateCustomerCommandRequest, IDataResult<CustomerResponse>>
{
    public async Task<IDataResult<CustomerResponse>> HandleAsync(UpdateCustomerCommandRequest command, CancellationToken cancellationToken)
    {
        var customer = await unitOfWork.GetReadRepository<Customer>().GetByIdAsync(command.Id, enableTracking: true, cancellationToken);
        if (customer is null)
        {
            return new ErrorDataResult<CustomerResponse>(ErrorType.NotFound, ResponseMessages.CustomerNotFound);
        }

        if (await customers.ExistsByIdentityNumberOrEmailAsync(customer.IdentityNumber, command.Email, customer.Id, cancellationToken))
        {
            return new ErrorDataResult<CustomerResponse>(ErrorType.Conflict, ResponseMessages.CustomerAlreadyExists);
        }

        var emailChanged = !string.Equals(customer.Email, command.Email, StringComparison.OrdinalIgnoreCase);
        var userId = customer.AppUserId;
        customer.Update(command.FirstName, command.LastName, command.Email, command.PhoneNumber, timeProvider.GetUtcNow().UtcDateTime);
        if (emailChanged)
        {
            var updated = await identityService.UpdateEmailAsync(userId, command.Email, cancellationToken);
            if (!updated.IsSuccess)
            {
                return new ErrorDataResult<CustomerResponse>(updated.ErrorType, updated.Message!, updated.Errors);
            }
        }

        await unitOfWork.SaveAsync(cancellationToken);

        var detail = await customers.GetDetailAsync(customer.Id, cancellationToken);
        return new SuccessDataResult<CustomerResponse>(detail!);
    }
}
