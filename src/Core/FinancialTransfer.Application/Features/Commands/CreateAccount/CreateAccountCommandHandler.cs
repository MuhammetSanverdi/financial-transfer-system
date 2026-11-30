using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Services;

namespace FinancialTransfer.Application.Features.Commands.CreateAccount;

public sealed class CreateAccountCommandHandler(
    IAccountRepository accounts,
    ICurrentUserService currentUser,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider) : ICommandHandler<CreateAccountCommandRequest, IDataResult<AccountResponse>>
{
    private const int MaxNumberAttempts = 3;

    public async Task<IDataResult<AccountResponse>> HandleAsync(CreateAccountCommandRequest command, CancellationToken cancellationToken)
    {
        var customerId = command.CustomerId ?? currentUser.CustomerId;
        if (customerId is null || await unitOfWork.GetReadRepository<Customer>().GetByIdAsync(customerId.Value, cancellationToken: cancellationToken) is null)
        {
            return new ErrorDataResult<AccountResponse>(ErrorType.NotFound, ResponseMessages.CustomerNotFound);
        }

        var accountNumber = await GenerateUnusedNumberAsync(cancellationToken);
        if (accountNumber is null)
        {
            return new ErrorDataResult<AccountResponse>(ErrorType.Conflict, ResponseMessages.AccountNumberUnavailable);
        }

        var account = Account.Open(customerId.Value, command.Name.Trim(), command.Currency, accountNumber, timeProvider.GetUtcNow().UtcDateTime);
        await unitOfWork.GetWriteRepository<Account>().AddAsync(account, cancellationToken);
        await unitOfWork.SaveAsync(cancellationToken);

        return new SuccessDataResult<AccountResponse>((await accounts.GetResponseAsync(account.Id, cancellationToken))!);
    }

    // A unique violation aborts the PostgreSQL transaction, so collisions are checked up front;
    // the unique index stays the final guard (a race surfaces as 409).
    private async Task<string?> GenerateUnusedNumberAsync(CancellationToken cancellationToken)
    {
        for (var attempt = 0; attempt < MaxNumberAttempts; attempt++)
        {
            var candidate = AccountNumberGenerator.Generate();
            if (await accounts.GetByAccountNumberAsync(candidate, cancellationToken) is null)
            {
                return candidate;
            }
        }

        return null;
    }
}
