using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.BatchTransfer;
using FinancialTransfer.Application.Options;
using FinancialTransfer.Application.Validations;
using FinancialTransfer.Domain.Services;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.UnitTests.Application.Validators;

public sealed class BatchTransferCommandRequestValidatorTests
{
    private readonly BatchTransferCommandRequestValidator _validator =
        new(Options.Create(new TransactionOptions { MaxBatchSize = 3 }));

    [Fact]
    public void BatchValidator_ValidItems_Passes()
    {
        _validator.Validate(Request(new(AccountNumberGenerator.Generate(), 10m), new(AccountNumberGenerator.Generate(), 0.01m)))
            .IsValid.ShouldBeTrue();
    }

    [Fact]
    public void BatchValidator_NoItems_FailsOnItems()
    {
        var result = _validator.Validate(Request());

        result.Errors.ShouldHaveSingleItem().PropertyName.ShouldBe(nameof(BatchTransferCommandRequest.Items));
    }

    [Fact]
    public void BatchValidator_MoreThanMaxBatchSize_FailsOnItems()
    {
        var items = Enumerable.Range(0, 4).Select(_ => new BatchTransferItem(AccountNumberGenerator.Generate(), 1m)).ToArray();

        _validator.Validate(Request(items)).Errors.ShouldHaveSingleItem().ErrorMessage.ShouldBe("Items must contain between 1 and 3 entries.");
    }

    [Fact]
    public void BatchValidator_DuplicateTarget_Fails()
    {
        var number = AccountNumberGenerator.Generate();

        _validator.Validate(Request(new(number, 1m), new(number, 2m)))
            .Errors.ShouldHaveSingleItem().ErrorMessage.ShouldBe(ValidationMessages.DuplicateBatchTarget);
    }

    [Fact]
    public void BatchValidator_InvalidItem_FailsOnItemProperty()
    {
        var result = _validator.Validate(Request(new(AccountNumberGenerator.Generate(), 1m), new("123", 0.001m)));

        result.Errors.Select(e => e.PropertyName).ShouldBe(["Items[1].TargetAccountNumber", "Items[1].Amount"], ignoreOrder: true);
    }

    private static BatchTransferCommandRequest Request(params BatchTransferItem[] items) =>
        new(Guid.CreateVersion7(), items, null) { IdempotencyKey = Guid.NewGuid().ToString() };
}
