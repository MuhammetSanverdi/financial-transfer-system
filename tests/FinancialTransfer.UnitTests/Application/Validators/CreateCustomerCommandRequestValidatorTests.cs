using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Commands.CreateCustomer;
using FinancialTransfer.Application.Validations;

namespace FinancialTransfer.UnitTests.Application.Validators;

public sealed class CreateCustomerCommandRequestValidatorTests
{
    private readonly CreateCustomerCommandRequestValidator _validator = new();

    private static CreateCustomerCommandRequest Valid() =>
        new("Ada", "Lovelace", "12345678901", "ada@test.local", "+905551234567", "Strong123!");

    [Fact]
    public void CreateCustomerValidator_ValidRequest_Passes()
    {
        _validator.Validate(Valid()).IsValid.ShouldBeTrue();
    }

    [Theory]
    [InlineData("1234567890")]
    [InlineData("123456789012")]
    [InlineData("1234567890a")]
    public void CreateCustomerValidator_InvalidIdentityNumber_Fails(string identityNumber)
    {
        var result = _validator.Validate(Valid() with { IdentityNumber = identityNumber });

        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.IdentityNumberInvalid);
    }

    [Theory]
    [InlineData("0551234567")]
    [InlineData("+90555")]
    [InlineData("+90555123456789012")]
    [InlineData("phone")]
    public void CreateCustomerValidator_InvalidPhoneNumber_Fails(string phoneNumber)
    {
        var result = _validator.Validate(Valid() with { PhoneNumber = phoneNumber });

        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.PhoneNumberInvalid);
    }

    [Fact]
    public void CreateCustomerValidator_ShortName_Fails()
    {
        var result = _validator.Validate(Valid() with { FirstName = "A" });

        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.FirstNameLength);
    }

    [Theory]
    [InlineData("   ")]
    [InlineData("")]
    public void CreateCustomerValidator_BlankNames_Fail(string blank)
    {
        var result = _validator.Validate(Valid() with { FirstName = blank, LastName = blank });

        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.FirstNameLength);
        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.LastNameLength);
    }

    [Fact]
    public void CreateCustomerValidator_WeakInitialPassword_Fails()
    {
        var result = _validator.Validate(Valid() with { InitialPassword = "password" });

        result.Errors.ShouldAllBe(e => e.PropertyName == nameof(CreateCustomerCommandRequest.InitialPassword));
        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.PasswordUppercase);
    }
}
