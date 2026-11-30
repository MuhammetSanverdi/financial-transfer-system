using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.ChangePassword;
using FinancialTransfer.Application.Validations;

namespace FinancialTransfer.UnitTests.Application.Validators;

public sealed class ChangePasswordCommandRequestValidatorTests
{
    private readonly ChangePasswordCommandRequestValidator _validator = new();

    [Fact]
    public void ChangePasswordValidator_WeakPassword_Fails()
    {
        var result = _validator.Validate(new ChangePasswordCommandRequest("Current123!", "password"));

        result.IsValid.ShouldBeFalse();
        result.Errors.ShouldAllBe(e => e.PropertyName == nameof(ChangePasswordCommandRequest.NewPassword));
        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.NewPasswordUppercase);
        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.NewPasswordDigit);
        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.NewPasswordSymbol);
    }

    [Fact]
    public void ChangePasswordValidator_StrongPassword_Passes()
    {
        _validator.Validate(new ChangePasswordCommandRequest("Current123!", "NewPass123!")).IsValid.ShouldBeTrue();
    }

    [Fact]
    public void ChangePasswordValidator_SameAsCurrent_Fails()
    {
        var result = _validator.Validate(new ChangePasswordCommandRequest("Current123!", "Current123!"));

        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.NewPasswordSameAsCurrent);
    }
}
