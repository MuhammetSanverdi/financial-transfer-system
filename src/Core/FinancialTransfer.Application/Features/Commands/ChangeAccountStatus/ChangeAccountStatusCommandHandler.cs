using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.UnitOfWorks;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Commands.ChangeAccountStatus;

public sealed class ChangeAccountStatusCommandHandler(
    IAccountRepository accounts,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider) : ICommandHandler<ChangeAccountStatusCommandRequest, IDataResult<AccountResponse>>
{
    public async Task<IDataResult<AccountResponse>> HandleAsync(ChangeAccountStatusCommandRequest command, CancellationToken cancellationToken)
    {
        // Row lock, like money movement: an optimistic xmin check never wins on an account with steady traffic.
        var account = (await accounts.LockForUpdateAsync([command.AccountId], cancellationToken)).SingleOrDefault();
        if (account is null)
        {
            return new ErrorDataResult<AccountResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (command.Status == AccountStatus.Active)
        {
            account.Activate(now);
        }
        else
        {
            account.Deactivate(now);
        }

        await unitOfWork.SaveAsync(cancellationToken);
        return new SuccessDataResult<AccountResponse>((await accounts.GetResponseAsync(account.Id, cancellationToken))!);
    }
}
