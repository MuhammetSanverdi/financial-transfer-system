using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Commands.BatchTransfer;
using FinancialTransfer.Application.Features.Commands.Deposit;
using FinancialTransfer.Application.Features.Commands.Transfer;
using FinancialTransfer.Application.Features.Commands.Withdraw;
using FinancialTransfer.Application.Features.Queries.GetTransactionDetail;
using FinancialTransfer.Application.Features.Queries.GetTransactions;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace FinancialTransfer.WebAPI.Controllers;

[Route("api/transactions")]
[EnableRateLimiting(AuthPolicies.MoneyRateLimit)]
public sealed class TransactionsController : ApiControllerBase
{
    private const string IdempotencyKeyHeader = "Idempotency-Key";
    private const string ReplayedHeader = "Idempotency-Replayed";

    /// <summary>Deposits into an account (admin: any; customer: own). Requires an Idempotency-Key header.</summary>
    [HttpPost("deposits")]
    [ProducesResponseType<SuccessDataResult<TransactionResultResponse>>(StatusCodes.Status201Created)]
    public async Task<IActionResult> DepositAsync(
        DepositCommandRequest request,
        [FromHeader(Name = IdempotencyKeyHeader)] string? idempotencyKey,
        [FromServices] ICommandHandler<DepositCommandRequest, IDataResult<TransactionResultResponse>> handler,
        CancellationToken cancellationToken) =>
        ToMoneyResult(await handler.HandleAsync(request with { IdempotencyKey = idempotencyKey ?? "" }, cancellationToken));

    /// <summary>Withdraws from an account (admin: any; customer: own). Requires an Idempotency-Key header.</summary>
    [HttpPost("withdrawals")]
    [ProducesResponseType<SuccessDataResult<TransactionResultResponse>>(StatusCodes.Status201Created)]
    public async Task<IActionResult> WithdrawAsync(
        WithdrawCommandRequest request,
        [FromHeader(Name = IdempotencyKeyHeader)] string? idempotencyKey,
        [FromServices] ICommandHandler<WithdrawCommandRequest, IDataResult<TransactionResultResponse>> handler,
        CancellationToken cancellationToken) =>
        ToMoneyResult(await handler.HandleAsync(request with { IdempotencyKey = idempotencyKey ?? "" }, cancellationToken));

    /// <summary>Transfers from an own account to an account number. Requires an Idempotency-Key header.</summary>
    [HttpPost("transfers")]
    [Authorize(Policy = AuthPolicies.CustomerOnly)]
    [ProducesResponseType<SuccessDataResult<TransactionResultResponse>>(StatusCodes.Status201Created)]
    public async Task<IActionResult> TransferAsync(
        TransferCommandRequest request,
        [FromHeader(Name = IdempotencyKeyHeader)] string? idempotencyKey,
        [FromServices] ICommandHandler<TransferCommandRequest, IDataResult<TransactionResultResponse>> handler,
        CancellationToken cancellationToken) =>
        ToMoneyResult(await handler.HandleAsync(request with { IdempotencyKey = idempotencyKey ?? "" }, cancellationToken));

    /// <summary>Transfers from an own account to several account numbers, all or nothing. Requires an Idempotency-Key header.</summary>
    [HttpPost("transfers/batch")]
    [Authorize(Policy = AuthPolicies.CustomerOnly)]
    [ProducesResponseType<SuccessDataResult<BatchTransferResponse>>(StatusCodes.Status201Created)]
    public async Task<IActionResult> BatchTransferAsync(
        BatchTransferCommandRequest request,
        [FromHeader(Name = IdempotencyKeyHeader)] string? idempotencyKey,
        [FromServices] ICommandHandler<BatchTransferCommandRequest, IDataResult<BatchTransferResponse>> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(request with { IdempotencyKey = idempotencyKey ?? "" }, cancellationToken);
        if (result.Data is { IsReplay: true })
        {
            Response.Headers[ReplayedHeader] = "true";
        }

        // No GET endpoint for a batch, so no Location header.
        return ToCreatedResult(result);
    }

    /// <summary>Lists all transactions, optionally only those touching a customer's accounts, with keyset paging.</summary>
    [HttpGet]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    [DisableRateLimiting]
    [ProducesResponseType<SuccessDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListAsync(
        [FromQuery] TransactionHistoryFilter filter,
        [FromQuery] Guid? customerId,
        [FromServices] IQueryHandler<GetTransactionsQueryRequest, IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetTransactionsQueryRequest(filter, customerId), cancellationToken));

    /// <summary>Returns a transaction with its ledger entries (admin: any; customer: own source or target).</summary>
    [HttpGet("{transactionNumber}")]
    [DisableRateLimiting]
    [ProducesResponseType<SuccessDataResult<TransactionDetailResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetByNumberAsync(
        string transactionNumber,
        [FromServices] IQueryHandler<GetTransactionDetailQueryRequest, IDataResult<TransactionDetailResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetTransactionDetailQueryRequest(transactionNumber), cancellationToken));

    // Completed → 201, Failed → 422 with the transaction in "data"; a replay returns the original status.
    private IActionResult ToMoneyResult(IDataResult<TransactionResultResponse> result)
    {
        if (result.Data is { IsReplay: true })
        {
            Response.Headers[ReplayedHeader] = "true";
        }

        return ToCreatedResult(result, result.Data is { Status: TransactionStatus.Completed } transaction
            ? $"/api/transactions/{transaction.TransactionNumber}"
            : null);
    }
}
