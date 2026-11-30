using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;
using FinancialTransfer.Application.Services.MoneyMovement;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Commands.Transfer;

public sealed class TransferCommandHandler(
    AccountAccessGuard accessGuard,
    IAccountRepository accounts,
    ICurrentUserService currentUser,
    MoneyMovementProcessor processor) : ICommandHandler<TransferCommandRequest, IDataResult<TransactionResultResponse>>
{
    public async Task<IDataResult<TransactionResultResponse>> HandleAsync(TransferCommandRequest command, CancellationToken cancellationToken)
    {
        if (!await accessGuard.CanAccessAsync(command.SourceAccountId, cancellationToken))
        {
            return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        // Untracked read; the processor locks both rows afterwards.
        var target = await accounts.GetByAccountNumberAsync(command.TargetAccountNumber, cancellationToken);
        if (target is null)
        {
            return new ErrorDataResult<TransactionResultResponse>(ErrorType.NotFound, ResponseMessages.RecipientAccountNotFound);
        }

        if (target.Id == command.SourceAccountId)
        {
            return new ErrorDataResult<TransactionResultResponse>(ErrorType.Validation, ResponseMessages.ValidationFailed,
                new Dictionary<string, string[]> { ["targetAccountNumber"] = [ValidationMessages.SameAccountTransfer] });
        }

        return await processor.ExecuteAsync(new MoneyMovementRequest(TransactionType.Transfer, currentUser.UserId,
            command.SourceAccountId, target.Id, command.Amount, command.Description, command.IdempotencyKey), cancellationToken);
    }
}
