using System.Globalization;
using System.Text.RegularExpressions;
using FinancialTransfer.Domain.Services;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class TransactionNumberGeneratorTests
{
    [Fact]
    public void TransactionNumberGenerator_Generate_HasPrefixDateAndLength()
    {
        var number = TransactionNumberGenerator.Generate(new DateOnly(2026, 11, 29));

        number.ShouldStartWith("FT20261129");
        number.Length.ShouldBe(20);
        Regex.IsMatch(number[10..], "^[0-9A-HJKMNP-TV-Z]{10}$").ShouldBeTrue();
    }

    [Fact]
    public void TransactionNumberGenerator_Generate_ReturnsDistinctValues()
    {
        var date = new DateOnly(2026, 11, 29);
        var set = Enumerable.Range(0, 1000).Select(_ => TransactionNumberGenerator.Generate(date)).ToHashSet();

        set.Count.ShouldBe(1000);
    }

    [Fact]
    public void TransactionNumberGenerator_Generate_NonGregorianCulture_KeepsGregorianDigits()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = new CultureInfo("th-TH");

            TransactionNumberGenerator.Generate(new DateOnly(2026, 11, 29)).ShouldStartWith("FT20261129");
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }
}
