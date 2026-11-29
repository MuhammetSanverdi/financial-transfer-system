using FinancialTransfer.Domain.Services;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class AccountNumberGeneratorTests
{
    [Fact]
    public void AccountNumberGenerator_Generate_Returns16DigitsWithValidLuhn()
    {
        for (var i = 0; i < 1000; i++)
        {
            var number = AccountNumberGenerator.Generate();

            number.Length.ShouldBe(16);
            number.ShouldAllBe(c => c >= '0' && c <= '9');
            number[0].ShouldNotBe('0');
            AccountNumberGenerator.IsValid(number).ShouldBeTrue();
        }
    }

    [Fact]
    public void AccountNumberGenerator_IsValid_RejectsAlteredDigit()
    {
        var number = AccountNumberGenerator.Generate();
        var altered = number[..5] + (char)('0' + ((number[5] - '0' + 1) % 10)) + number[6..];

        AccountNumberGenerator.IsValid(altered).ShouldBeFalse();
    }

    [Theory]
    [InlineData("4111111111111111")]
    [InlineData("4539148803436467")]
    [InlineData("5500000000000004")]
    [InlineData("1234567812345670")]
    public void AccountNumberGenerator_IsValid_AcceptsKnownLuhnNumbers(string value)
    {
        AccountNumberGenerator.IsValid(value).ShouldBeTrue();
    }

    [Theory]
    [InlineData("4111111111111112")]
    [InlineData("4111111111111121")]
    [InlineData("0000000000000000")] // Luhn-valid but leading zero
    public void AccountNumberGenerator_IsValid_RejectsInvalidChecksumOrLeadingZero(string value)
    {
        AccountNumberGenerator.IsValid(value).ShouldBeFalse();
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("123")]
    [InlineData("12345678901234AB")]
    [InlineData("411111111111116")]   // Luhn-valid, 15 digits
    [InlineData("41111111111111113")] // Luhn-valid, 17 digits
    [InlineData("411111111111111 ")]
    [InlineData("٤١١١١١١١١١١١١١١١")] // non-ASCII digits
    public void AccountNumberGenerator_IsValid_RejectsMalformed(string? value)
    {
        AccountNumberGenerator.IsValid(value).ShouldBeFalse();
    }
}
