using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Queries.GetAccountStatement;
using FinancialTransfer.Application.Features.Queries.GetPeriodicReport;
using FinancialTransfer.Application.Features.Queries.GetSummaryReport;
using FinancialTransfer.Application.Features.Queries.GetTransactionStats;
using FinancialTransfer.Application.Results;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.OutputCaching;

namespace FinancialTransfer.WebAPI.Controllers;

// Customers see only their own accounts; admins see everything and may narrow by customerId/accountId.
[Route("api/reports")]
[OutputCache(PolicyName = ReportsCachePolicy.Name)]
public sealed class ReportsController : ApiControllerBase
{
    /// <summary>Total in, out and net per currency over a date range.</summary>
    [HttpGet("summary")]
    [ProducesResponseType<SuccessDataResult<SummaryReportResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSummaryAsync(
        [FromQuery, BindRequired] DateOnly from, [FromQuery, BindRequired] DateOnly to, [FromQuery] Guid? accountId, [FromQuery] Guid? customerId,
        [FromServices] IQueryHandler<GetSummaryReportQueryRequest, IDataResult<SummaryReportResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetSummaryReportQueryRequest(from, to, accountId, customerId), cancellationToken));

    /// <summary>Totals per day, ISO week (Monday start) or month.</summary>
    [HttpGet("periodic")]
    [ProducesResponseType<SuccessDataResult<IReadOnlyList<PeriodicReportItem>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPeriodicAsync(
        [FromQuery] ReportPeriod period, [FromQuery, BindRequired] DateOnly from, [FromQuery, BindRequired] DateOnly to, [FromQuery] Guid? accountId, [FromQuery] Guid? customerId,
        [FromServices] IQueryHandler<GetPeriodicReportQueryRequest, IDataResult<IReadOnlyList<PeriodicReportItem>>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetPeriodicReportQueryRequest(period, from, to, accountId, customerId), cancellationToken));

    /// <summary>Opening balance, movements and closing balance of an account (admin: any; customer: own).</summary>
    [HttpGet("accounts/{id:guid}/statement")]
    [ProducesResponseType<SuccessDataResult<AccountStatementResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStatementAsync(
        Guid id, [FromQuery, BindRequired] DateOnly from, [FromQuery, BindRequired] DateOnly to,
        [FromServices] IQueryHandler<GetAccountStatementQueryRequest, IDataResult<AccountStatementResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetAccountStatementQueryRequest(id, from, to), cancellationToken));

    /// <summary>Completed versus failed counts and amounts by transaction type.</summary>
    [HttpGet("transaction-stats")]
    [ProducesResponseType<SuccessDataResult<TransactionStatsResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTransactionStatsAsync(
        [FromQuery, BindRequired] DateOnly from, [FromQuery, BindRequired] DateOnly to, [FromQuery] Guid? accountId, [FromQuery] Guid? customerId,
        [FromServices] IQueryHandler<GetTransactionStatsQueryRequest, IDataResult<TransactionStatsResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetTransactionStatsQueryRequest(from, to, accountId, customerId), cancellationToken));
}
