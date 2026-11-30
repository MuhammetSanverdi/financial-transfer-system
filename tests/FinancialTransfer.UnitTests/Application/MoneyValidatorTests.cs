using FinancialTransfer.Application.Features.Commands.Deposit;
using FinancialTransfer.Application.Features.Commands.Transfer;
using FinancialTransfer.Application.Features.Commands.Withdraw;
using FinancialTransfer.Application.Options;
using FinancialTransfer.Application.Validations;
using FinancialTransfer.Domain.Services;
using Microsoft.Extensions.Options;

namespace FinancialTransfer.UnitTests.Application;

public sealed class MoneyValidatorTests
{
    private static readonly IOptions<TransactionOptions> Options = Microsoft.Extensions.Options.Options.Create(new TransactionOptions());
    private static readonly string Key = Guid.NewGuid().ToString();

    public static TheoryData<decimal, bool> Amounts => new()
    {
        { 0m, false },
        { -1m, false },
        { 0.001m, false },
        { 0.01m, true },
        { 1_000_000m, true },
        { 1_000_000.01m, false },
        { decimal.MaxValue, false }
    };

    [Theory]
    [MemberData(nameof(Amounts))]
    public void MoneyValidator_AmountPrecision_Theory(decimal amount, bool isValid)
    {
        new DepositCommandRequestValidator(Options).Validate(new DepositCommandRequest(Guid.CreateVersion7(), amount, null) { IdempotencyKey = Key })
            .IsValid.ShouldBe(isValid);
        new WithdrawCommandRequestValidator(Options).Validate(new WithdrawCommandRequest(Guid.CreateVersion7(), amount, null) { IdempotencyKey = Key })
            .IsValid.ShouldBe(isValid);
        new TransferCommandRequestValidator(Options).Validate(new TransferCommandRequest(Guid.CreateVersion7(), AccountNumberGenerator.Generate(), amount, null) { IdempotencyKey = Key })
            .IsValid.ShouldBe(isValid);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not-a-guid")]
    public void MoneyValidator_InvalidIdempotencyKey_FailsOnIdempotencyKey(string key)
    {
        var result = new DepositCommandRequestValidator(Options).Validate(new DepositCommandRequest(Guid.CreateVersion7(), 10m, null) { IdempotencyKey = key });

        result.Errors.ShouldHaveSingleItem().PropertyName.ShouldBe(nameof(DepositCommandRequest.IdempotencyKey));
    }

    [Fact]
    public void MoneyValidator_DescriptionTooLong_Fails()
    {
        var result = new WithdrawCommandRequestValidator(Options).Validate(new WithdrawCommandRequest(Guid.CreateVersion7(), 10m, new string('x', 251)) { IdempotencyKey = Key });

        result.Errors.ShouldHaveSingleItem().PropertyName.ShouldBe(nameof(WithdrawCommandRequest.Description));
    }

    [Fact]
    public void TransferValidator_InvalidAccountNumber_Fails()
    {
        var result = new TransferCommandRequestValidator(Options).Validate(new TransferCommandRequest(Guid.CreateVersion7(), "123", 10m, null) { IdempotencyKey = Key });

        result.Errors.ShouldHaveSingleItem().PropertyName.ShouldBe(nameof(TransferCommandRequest.TargetAccountNumber));
    }
}
