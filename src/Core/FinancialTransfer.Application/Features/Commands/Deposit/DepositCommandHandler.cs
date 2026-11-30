using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;
using FinancialTransfer.Application.Services.MoneyMovement;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Commands.Deposit;

public sealed class DepositCommandHandler(
    AccountAccessGuard accessGuard,
    ICurrentUserService currentUser,
    MoneyMovementProcessor processor) : ICommandHandler<DepositCommandRequest, IDataResult<TransactionResultResponse>>
{
    public async Task<IDataResult<TransactionResultResponse>> HandleAsync(DepositCommandRequest command, CancellationToken cancellationToken)
    {
        if (!await accessGuard.CanAccessAsync(command.AccountId, cancellationToken))
        {
            return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        return await processor.ExecuteAsync(new MoneyMovementRequest(TransactionType.Deposit, currentUser.UserId,
            SourceAccountId: null, TargetAccountId: command.AccountId, command.Amount, command.Description, command.IdempotencyKey), cancellationToken);
    }
}
