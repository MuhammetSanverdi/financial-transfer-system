using System.Buffers.Text;
using System.Text;
using FinancialTransfer.Application.Common;
using SortDirection = FinancialTransfer.Application.Common.SortDirection;

namespace FinancialTransfer.UnitTests.Application;

public sealed class HistoryCursorTests
{
    private static readonly Guid Id = Guid.Parse("0192f0a0-0000-7000-8000-000000000001");

    [Fact]
    public void HistoryCursor_EncodeDecode_RoundTrips()
    {
        var byDate = new HistoryCursor(HistorySortBy.CreatedAt, SortDirection.Desc, new DateTime(2026, 11, 30, 8, 15, 0, DateTimeKind.Utc), null, Id);
        var byAmount = new HistoryCursor(HistorySortBy.Amount, SortDirection.Asc, null, 123.45m, Id);

        HistoryCursor.TryDecode(byDate.Encode(), out var decodedDate).ShouldBeTrue();
        HistoryCursor.TryDecode(byAmount.Encode(), out var decodedAmount).ShouldBeTrue();

        decodedDate.ShouldBe(byDate);
        decodedDate!.CreatedAt!.Value.Kind.ShouldBe(DateTimeKind.Utc);
        decodedAmount.ShouldBe(byAmount);
    }

    [Theory]
    [InlineData("")]
    [InlineData("not base64 !!!")]
    [InlineData("abc")]
    [InlineData("[1,2]")]
    [InlineData("{}")]
    [InlineData("""{"SortBy":99,"SortDirection":1,"CreatedAt":"2026-11-30T08:15:00Z","Id":"0192f0a0-0000-7000-8000-000000000001"}""")]
    [InlineData("""{"SortBy":1,"SortDirection":2,"CreatedAt":null,"Amount":5,"Id":"0192f0a0-0000-7000-8000-000000000001"}""")]
    [InlineData("""{"SortBy":1,"SortDirection":2,"CreatedAt":"2026-11-30T08:15:00","Id":"0192f0a0-0000-7000-8000-000000000001"}""")]
    [InlineData("""{"SortBy":2,"SortDirection":1,"Amount":5}""")]
    public void HistoryCursor_TryDecode_Garbage_ReturnsFalse(string raw)
    {
        // JSON-looking inputs are base64url-encoded so only their content is invalid.
        var value = raw.StartsWith('{') || raw.StartsWith('[') ? Base64Url.EncodeToString(Encoding.UTF8.GetBytes(raw)) : raw;

        HistoryCursor.TryDecode(value, out var cursor).ShouldBeFalse();
        cursor.ShouldBeNull();
    }
}
