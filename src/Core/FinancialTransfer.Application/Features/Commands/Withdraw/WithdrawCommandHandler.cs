using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;
using FinancialTransfer.Application.Services.MoneyMovement;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Commands.Withdraw;

public sealed class WithdrawCommandHandler(
    AccountAccessGuard accessGuard,
    ICurrentUserService currentUser,
    MoneyMovementProcessor processor) : ICommandHandler<WithdrawCommandRequest, IDataResult<TransactionResultResponse>>
{
    public async Task<IDataResult<TransactionResultResponse>> HandleAsync(WithdrawCommandRequest command, CancellationToken cancellationToken)
    {
        if (!await accessGuard.CanAccessAsync(command.AccountId, cancellationToken))
        {
            return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        return await processor.ExecuteAsync(new MoneyMovementRequest(TransactionType.Withdrawal, currentUser.UserId,
            SourceAccountId: command.AccountId, TargetAccountId: null, command.Amount, command.Description, command.IdempotencyKey), cancellationToken);
    }
}
