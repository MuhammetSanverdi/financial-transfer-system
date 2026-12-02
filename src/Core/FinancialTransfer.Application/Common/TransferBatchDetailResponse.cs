namespace FinancialTransfer.Application.Common;

// A failed batch has no items: nothing was moved, so no transactions were written.
public sealed record TransferBatchDetailResponse(TransferBatchResponse Batch, IReadOnlyList<TransferBatchItemResponse> Items);

public sealed record TransferBatchItemResponse(string TransactionNumber, string TargetAccountNumber, string TargetCustomerName, decimal Amount);
