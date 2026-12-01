using System.Text;
using FinancialTransfer.Application.Common;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.WebAPI.Common;

namespace FinancialTransfer.UnitTests.WebApi;

public sealed class TransactionCsvWriterTests
{
    [Theory]
    [InlineData("=HYPERLINK(\"http://x\")", "\"'=HYPERLINK(\"\"http://x\"\")\"")]
    [InlineData("+1", "'+1")]
    [InlineData("-1", "'-1")]
    [InlineData("@SUM(A1)", "'@SUM(A1)")]
    [InlineData("\tcmd", "'\tcmd")]
    [InlineData("\rcmd", "\"'\rcmd\"")]
    [InlineData("rent", "rent")]
    public async Task WriteAsync_Description_IsNeutralizedAgainstFormulaInjection(string description, string expected)
    {
        var row = new TransactionHistoryItemResponse(Guid.NewGuid(), "TX1", TransactionType.Transfer, TransactionStatus.Completed,
            EntryDirection.Credit, 10m, Currency.TRY, 10m, "ACC", description, null, new DateTime(2026, 11, 30, 0, 0, 0, DateTimeKind.Utc), null,
            null, null);
        using var stream = new MemoryStream();

        await TransactionCsvWriter.WriteAsync(stream, ToAsync(row), TestContext.Current.CancellationToken);

        var line = Encoding.UTF8.GetString(stream.ToArray()).Split(Environment.NewLine)[1];
        line.ShouldContain($",ACC,{expected},,");
    }

    private static async IAsyncEnumerable<TransactionHistoryItemResponse> ToAsync(TransactionHistoryItemResponse row)
    {
        await Task.CompletedTask;
        yield return row;
    }
}
