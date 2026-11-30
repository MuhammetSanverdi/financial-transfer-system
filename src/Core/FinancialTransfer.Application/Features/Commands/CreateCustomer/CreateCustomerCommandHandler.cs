using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Concrete.Identity;

namespace FinancialTransfer.Application.Features.Commands.CreateCustomer;

public sealed class CreateCustomerCommandHandler(
    ICustomerRepository customers,
    IIdentityService identityService,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider) : ICommandHandler<CreateCustomerCommandRequest, IDataResult<CustomerResponse>>
{
    public async Task<IDataResult<CustomerResponse>> HandleAsync(CreateCustomerCommandRequest command, CancellationToken cancellationToken)
    {
        if (await customers.ExistsByIdentityNumberOrEmailAsync(command.IdentityNumber, command.Email, null, cancellationToken))
        {
            return new ErrorDataResult<CustomerResponse>(ErrorType.Conflict, ResponseMessages.CustomerAlreadyExists);
        }

        // A failure here returns an error result, so the command transaction rolls back.
        var user = await identityService.CreateUserAsync(command.Email, command.InitialPassword, RoleNames.Customer, true, cancellationToken);
        if (!user.IsSuccess)
        {
            return new ErrorDataResult<CustomerResponse>(user.ErrorType, user.Message!, user.Errors);
        }

        var customer = Customer.Create(command.FirstName, command.LastName, command.IdentityNumber, command.Email,
            command.PhoneNumber, user.Data, timeProvider.GetUtcNow().UtcDateTime);
        await unitOfWork.GetWriteRepository<Customer>().AddAsync(customer, cancellationToken);
        await unitOfWork.SaveAsync(cancellationToken);
        await identityService.LinkCustomerAsync(user.Data, customer.Id, cancellationToken);

        var detail = await customers.GetDetailAsync(customer.Id, cancellationToken);
        return new SuccessDataResult<CustomerResponse>(detail!);
    }
}
