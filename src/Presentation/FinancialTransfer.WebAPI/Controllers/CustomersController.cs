using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Application.Features.Commands.CreateCustomer;
using FinancialTransfer.Application.Features.Commands.UpdateCustomer;
using FinancialTransfer.Application.Features.Queries.GetCustomerById;
using FinancialTransfer.Application.Features.Queries.GetCustomers;
using FinancialTransfer.Application.Results;
using FinancialTransfer.WebAPI.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace FinancialTransfer.WebAPI.Controllers;

[Route("api/customers")]
[Authorize(Policy = AuthPolicies.AdminOnly)]
public sealed class CustomersController : ApiControllerBase
{
    /// <summary>Creates a customer with a login that must change its password on first sign-in.</summary>
    [HttpPost]
    [ProducesResponseType<SuccessDataResult<CustomerResponse>>(StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateAsync(
        CreateCustomerCommandRequest request,
        [FromServices] ICommandHandler<CreateCustomerCommandRequest, IDataResult<CustomerResponse>> handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(request, cancellationToken);
        return ToCreatedResult(result, result.Data is { } customer ? $"/api/customers/{customer.Id}" : null);
    }

    /// <summary>Updates the contact details of a customer.</summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType<SuccessDataResult<CustomerResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateAsync(
        Guid id,
        UpdateCustomerCommandRequest request,
        [FromServices] ICommandHandler<UpdateCustomerCommandRequest, IDataResult<CustomerResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(request with { Id = id }, cancellationToken));

    /// <summary>Lists customers, optionally filtered by a name, email or identity number prefix.</summary>
    [HttpGet]
    [ProducesResponseType<SuccessDataResult<PagedResponse<CustomerListItemResponse>>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> ListAsync(
        [FromQuery] GetCustomersQueryRequest request,
        [FromServices] IQueryHandler<GetCustomersQueryRequest, IDataResult<PagedResponse<CustomerListItemResponse>>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(request, cancellationToken));

    /// <summary>Returns a customer with its accounts.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<SuccessDataResult<CustomerResponse>>(StatusCodes.Status200OK)]
    public async Task<IActionResult> GetByIdAsync(
        Guid id,
        [FromServices] IQueryHandler<GetCustomerByIdQueryRequest, IDataResult<CustomerResponse>> handler,
        CancellationToken cancellationToken) =>
        ToActionResult(await handler.HandleAsync(new GetCustomerByIdQueryRequest(id), cancellationToken));
}
