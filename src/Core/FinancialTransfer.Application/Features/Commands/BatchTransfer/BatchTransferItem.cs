namespace FinancialTransfer.Application.Features.Commands.BatchTransfer;

public sealed record BatchTransferItem(string TargetAccountNumber, decimal Amount);
