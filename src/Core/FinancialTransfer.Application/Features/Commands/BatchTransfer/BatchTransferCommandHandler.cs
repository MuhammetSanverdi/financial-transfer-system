using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;
using FinancialTransfer.Application.Services.MoneyMovement;

namespace FinancialTransfer.Application.Features.Commands.BatchTransfer;

public sealed class BatchTransferCommandHandler(
    AccountAccessGuard accessGuard,
    IAccountRepository accounts,
    ICurrentUserService currentUser,
    MoneyMovementProcessor processor) : ICommandHandler<BatchTransferCommandRequest, IDataResult<BatchTransferResponse>>
{
    public async Task<IDataResult<BatchTransferResponse>> HandleAsync(BatchTransferCommandRequest command, CancellationToken cancellationToken)
    {
        if (!await accessGuard.CanAccessAsync(command.SourceAccountId, cancellationToken))
        {
            return new ErrorDataResult<BatchTransferResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        // Untracked read; the processor locks all rows afterwards. The validator already rejected duplicate numbers.
        var targetIds = await accounts.GetIdsByAccountNumbersAsync(command.Items.Select(i => i.TargetAccountNumber).ToList(), cancellationToken);
        if (targetIds.Count != command.Items.Count)
        {
            return new ErrorDataResult<BatchTransferResponse>(ErrorType.NotFound, ResponseMessages.RecipientAccountNotFound);
        }

        var items = command.Items.Select(i => (TargetAccountId: targetIds[i.TargetAccountNumber], i.Amount)).ToList();
        var sourceIndex = items.FindIndex(i => i.TargetAccountId == command.SourceAccountId);
        if (sourceIndex >= 0)
        {
            return new ErrorDataResult<BatchTransferResponse>(ErrorType.Validation, ResponseMessages.ValidationFailed,
                new Dictionary<string, string[]> { [$"items[{sourceIndex}].targetAccountNumber"] = [ValidationMessages.SameAccountTransfer] });
        }

        return await processor.ExecuteBatchAsync(currentUser.UserId, command.SourceAccountId, items, command.Description,
            command.IdempotencyKey, cancellationToken);
    }
}
