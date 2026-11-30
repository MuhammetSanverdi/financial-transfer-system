using System.Globalization;
using FinancialTransfer.Application.Services.MoneyMovement;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.UnitTests.Application;

public sealed class RequestHasherTests
{
    private static readonly Guid Source = Guid.Parse("0192f0a0-0000-7000-8000-000000000001");
    private static readonly Guid Target = Guid.Parse("0192f0a0-0000-7000-8000-000000000002");

    [Fact]
    public void RequestHasher_SameInputs_SameHash_DifferentAmount_DifferentHash()
    {
        var first = RequestHasher.Hash(TransactionType.Transfer, Source, Target, 100m, "rent");
        var second = RequestHasher.Hash(TransactionType.Transfer, Source, Target, 100m, "rent");
        var otherAmount = RequestHasher.Hash(TransactionType.Transfer, Source, Target, 100.01m, "rent");

        first.ShouldBe(second);
        otherAmount.ShouldNotBe(first);
    }

    [Fact]
    public void RequestHasher_Hash_IsLowercaseSha256Hex()
    {
        var hash = RequestHasher.Hash(TransactionType.Deposit, null, Target, 10m, null);

        hash.Length.ShouldBe(64);
        hash.ShouldAllBe(c => char.IsAsciiHexDigitLower(c) || char.IsAsciiDigit(c));
    }

    [Fact]
    public void RequestHasher_Hash_MatchesKnownValue()
    {
        // sha256("Transfer|0192f0a0-0000-7000-8000-000000000001|0192f0a0-0000-7000-8000-000000000002|100.00|rent")
        var hash = RequestHasher.Hash(TransactionType.Transfer, Source, Target, 100m, "rent");

        hash.ShouldBe(KnownHash);
    }

    [Fact]
    public void RequestHasher_AmountScale_DoesNotChangeHash()
    {
        // 100 and 100.00 are the same amount; F2 formatting makes them hash the same.
        RequestHasher.Hash(TransactionType.Deposit, null, Target, 100m, null)
            .ShouldBe(RequestHasher.Hash(TransactionType.Deposit, null, Target, 100.00m, null));
    }

    [Fact]
    public void RequestHasher_NullAndEmptyDescription_HashTheSame()
    {
        RequestHasher.Hash(TransactionType.Deposit, null, Target, 5m, null)
            .ShouldBe(RequestHasher.Hash(TransactionType.Deposit, null, Target, 5m, ""));
    }

    [Fact]
    public void RequestHasher_DifferentType_DifferentHash()
    {
        RequestHasher.Hash(TransactionType.Deposit, null, Target, 5m, null)
            .ShouldNotBe(RequestHasher.Hash(TransactionType.Withdrawal, null, Target, 5m, null));
    }

    [Fact]
    public void RequestHasher_Hash_IgnoresCurrentCulture()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            // tr-TR formats 100.5 as "100,50"; the hash must not depend on the server's culture.
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("tr-TR");
            var turkish = RequestHasher.Hash(TransactionType.Transfer, Source, Target, 100.5m, "rent");

            CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
            var invariant = RequestHasher.Hash(TransactionType.Transfer, Source, Target, 100.5m, "rent");

            turkish.ShouldBe(invariant);
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    private const string KnownHash = "dbd42f85b6e7ef41faf29733a07d86c370de194f4d8190b7b238c3adba22fe22";
}
