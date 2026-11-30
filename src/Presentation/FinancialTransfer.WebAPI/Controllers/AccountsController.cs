using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Commands.ChangeAccountStatus;
using FinancialTransfer.Application.Features.Commands.CreateAccount;
using FinancialTransfer.Application.Features.Queries.ExportAccountTransactions;
using FinancialTransfer.Application.Features.Queries.GetAccountTransactions;
using FinancialTransfer.Application.Features.Queries.GetAccountById;
using FinancialTransfer.Application.Features.Queries.GetMyAccounts;
using FinancialTransfer.Application.Features.Queries.LookupAccount;
using FinancialTransfer.Application.Results;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace FinancialTransfer.WebAPI.Controllers;

[Route("api/accounts")]
public sealed class AccountsController : ApiControllerBase
{
    /// <summary>Opens a new account for the signed-in customer.</summary>
    [HttpPost]
    [Authorize(Policy = AuthPolicies.CustomerOnly)]
    [ProducesResponseType<SuccessDataResult<AccountResponse>>(StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateAsync(
        CreateAccountCommandRequest request,
        [FromServices] ICommandHandler<CreateAccountCommandRequest, IDataResult<AccountResponse>> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(request with { CustomerId = null }, cancellationToken);
        return ToCreatedResult(result, result.Data is { } account ? $"/api/accounts/{account.Id}" : null);
    }

    /// <summary>Lists the signed-in customer's accounts.</summary>
    [HttpGet("me")]
    [Authorize(Policy = AuthPolicies.CustomerOnly)]
    [ProducesResponseType<SuccessDataResult<IReadOnlyList<AccountResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMineAsync(
        [FromServices] IQueryHandler<GetMyAccountsQueryRequest, IDataResult<IReadOnlyList<AccountResponse>>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetMyAccountsQueryRequest(), cancellationToken));

    /// <summary>Finds an account by number and returns only the masked holder name, currency and active flag.</summary>
    [HttpGet("lookup")]
    [Authorize(Policy = AuthPolicies.CustomerOnly)]
    [EnableRateLimiting(AuthPolicies.LookupRateLimit)]
    [ProducesResponseType<SuccessDataResult<AccountLookupResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> LookupAsync(
        [FromQuery] LookupAccountQueryRequest request,
        [FromServices] IQueryHandler<LookupAccountQueryRequest, IDataResult<AccountLookupResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(request, cancellationToken));

    /// <summary>Returns an account the caller may access (admin: any; customer: own).</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<SuccessDataResult<AccountResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetByIdAsync(
        Guid id,
        [FromServices] IQueryHandler<GetAccountByIdQueryRequest, IDataResult<AccountResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetAccountByIdQueryRequest(id), cancellationToken));

    /// <summary>Lists an account's transactions, failed attempts included, with keyset paging (admin: any; customer: own).</summary>
    [HttpGet("{id:guid}/transactions")]
    [ProducesResponseType<SuccessDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTransactionsAsync(
        Guid id,
        [FromQuery] TransactionHistoryFilter filter,
        [FromServices] IQueryHandler<GetAccountTransactionsQueryRequest, IDataResult<CursorPagedResponse<TransactionHistoryItemResponse>>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetAccountTransactionsQueryRequest(id, filter), cancellationToken));

    /// <summary>Streams an account's matching transactions as CSV (admin: any; customer: own).</summary>
    [HttpGet("{id:guid}/transactions/export")]
    [Produces("text/csv")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> ExportTransactionsAsync(
        Guid id,
        [FromQuery] TransactionHistoryFilter filter,
        [FromServices] IQueryHandler<ExportAccountTransactionsQueryRequest, IDataResult<IAsyncEnumerable<TransactionHistoryItemResponse>>> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(new ExportAccountTransactionsQueryRequest(id, filter.WithoutPaging()), cancellationToken);
        if (!result.IsSuccess || result.Data is null)
        {
            return ToActionResult(result);
        }

        Response.ContentType = "text/csv; charset=utf-8";
        Response.Headers.ContentDisposition = $"attachment; filename=\"transactions-{id}.csv\"";
        await TransactionCsvWriter.WriteAsync(Response.Body, result.Data, cancellationToken);
        return new EmptyResult();
    }

    /// <summary>Activates or deactivates an account.</summary>
    [HttpPatch("{id:guid}/status")]
    [Authorize(Policy = AuthPolicies.AdminOnly)]
    [ProducesResponseType<SuccessDataResult<AccountResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ChangeStatusAsync(
        Guid id,
        ChangeAccountStatusCommandRequest request,
        [FromServices] ICommandHandler<ChangeAccountStatusCommandRequest, IDataResult<AccountResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(request with { AccountId = id }, cancellationToken));
}
