using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Features.Queries.GetCustomers;
using FinancialTransfer.Application.Validations;

namespace FinancialTransfer.UnitTests.Application.Validators;

public sealed class GetCustomersQueryRequestValidatorTests
{
    private readonly GetCustomersQueryRequestValidator _validator = new();

    [Theory]
    [InlineData(0)]
    [InlineData(1_000_001)]
    [InlineData(int.MaxValue)]
    public void GetCustomersValidator_PageOutOfRange_Fails(int page)
    {
        var result = _validator.Validate(new GetCustomersQueryRequest(null, page));

        result.Errors.Select(e => e.ErrorMessage).ShouldContain(ValidationMessages.PageInvalid);
    }

    [Fact]
    public void GetCustomersValidator_MaxPage_Passes()
    {
        _validator.Validate(new GetCustomersQueryRequest(null, 1_000_000)).IsValid.ShouldBeTrue();
    }
}
