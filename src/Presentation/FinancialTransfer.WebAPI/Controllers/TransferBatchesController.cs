using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Queries.GetTransferBatchById;
using FinancialTransfer.Application.Features.Queries.GetTransferBatches;
using FinancialTransfer.Application.Results;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FinancialTransfer.WebAPI.Controllers;

[Route("api/transfer-batches")]
[Authorize(Policy = AuthPolicies.AdminOnly)]
public sealed class TransferBatchesController : ApiControllerBase
{
    /// <summary>Lists batch transfers, newest first, completed and failed alike.</summary>
    [HttpGet]
    [ProducesResponseType<SuccessDataResult<PagedResponse<TransferBatchResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListAsync(
        [FromQuery] GetTransferBatchesQueryRequest request,
        [FromServices] IQueryHandler<GetTransferBatchesQueryRequest, IDataResult<PagedResponse<TransferBatchResponse>>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(request, cancellationToken));

    /// <summary>Returns a batch transfer with its items; a failed batch has none.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<SuccessDataResult<TransferBatchDetailResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetByIdAsync(
        Guid id,
        [FromServices] IQueryHandler<GetTransferBatchByIdQueryRequest, IDataResult<TransferBatchDetailResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetTransferBatchByIdQueryRequest(id), cancellationToken));
}
