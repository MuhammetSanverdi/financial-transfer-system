using System.Globalization;
using FinancialTransfer.Application.Services.MoneyMovement;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.UnitTests.Application;

public sealed class RequestHasherBatchTests
{
    private static readonly Guid Source = Guid.Parse("0192f0a0-0000-7000-8000-000000000001");
    private static readonly Guid First = Guid.Parse("0192f0a0-0000-7000-8000-000000000002");
    private static readonly Guid Second = Guid.Parse("0192f0a0-0000-7000-8000-000000000003");

    [Fact]
    public void HashBatch_SameInputs_SameHash()
    {
        RequestHasher.HashBatch(Source, [(First, 10m), (Second, 20m)], "payroll")
            .ShouldBe(RequestHasher.HashBatch(Source, [(First, 10.00m), (Second, 20m)], "payroll"));
    }

    [Fact]
    public void HashBatch_ItemOrder_ChangesHash()
    {
        RequestHasher.HashBatch(Source, [(First, 10m), (Second, 20m)], null)
            .ShouldNotBe(RequestHasher.HashBatch(Source, [(Second, 20m), (First, 10m)], null));
    }

    [Fact]
    public void HashBatch_DifferentAmount_DifferentHash()
    {
        RequestHasher.HashBatch(Source, [(First, 10m)], null)
            .ShouldNotBe(RequestHasher.HashBatch(Source, [(First, 10.01m)], null));
    }

    [Fact]
    public void HashBatch_NullAndEmptyDescription_HashTheSame()
    {
        RequestHasher.HashBatch(Source, [(First, 10m)], null)
            .ShouldBe(RequestHasher.HashBatch(Source, [(First, 10m)], ""));
    }

    [Fact]
    public void HashBatch_Hash_IsLowercaseSha256Hex()
    {
        var hash = RequestHasher.HashBatch(Source, [(First, 10m)], "payroll");

        hash.Length.ShouldBe(64);
        hash.ShouldAllBe(c => char.IsAsciiHexDigitLower(c) || char.IsAsciiDigit(c));
    }

    [Fact]
    public void HashBatch_Hash_IgnoresCurrentCulture()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("tr-TR");
            var turkish = RequestHasher.HashBatch(Source, [(First, 100.5m)], "payroll");

            CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
            var invariant = RequestHasher.HashBatch(Source, [(First, 100.5m)], "payroll");

            turkish.ShouldBe(invariant);
        }
        finally
        {
            CultureInfo.CurrentCulture = original;
        }
    }

    [Fact]
    public void HashBatch_DiffersFromSingleTransferHash()
    {
        RequestHasher.HashBatch(Source, [(First, 10m)], null)
            .ShouldNotBe(RequestHasher.Hash(TransactionType.Transfer, Source, First, 10m, null));
    }
}
