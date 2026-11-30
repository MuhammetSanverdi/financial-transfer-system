using System.Globalization;
using System.Text;
using FinancialTransfer.Application.Common;

namespace FinancialTransfer.WebAPI.Common;

public static class TransactionCsvWriter
{
    private const int FlushEvery = 500;
    private const string Header =
        "TransactionNumber,CreatedAt,Type,Status,Direction,Amount,Currency,BalanceAfter,CounterpartyAccountNumber,Description,FailureReason,CompletedAt";

    // Rows go out as they are read, so memory stays flat however long the history is.
    public static async Task WriteAsync(Stream body, IAsyncEnumerable<TransactionHistoryItemResponse> rows, CancellationToken cancellationToken)
    {
        await using var writer = new StreamWriter(body, new UTF8Encoding(encoderShouldEmitUTF8Identifier: false), leaveOpen: true);
        await writer.WriteLineAsync(Header.AsMemory(), cancellationToken);

        var count = 0;
        await foreach (var row in rows.WithCancellation(cancellationToken))
        {
            await writer.WriteLineAsync(ToLine(row).AsMemory(), cancellationToken);
            if (++count % FlushEvery == 0)
            {
                await writer.FlushAsync(cancellationToken);
            }
        }

        await writer.FlushAsync(cancellationToken);
    }

    private static string ToLine(TransactionHistoryItemResponse r) => string.Join(',',
        r.TransactionNumber,
        r.CreatedAt.ToString("O", CultureInfo.InvariantCulture),
        r.Type,
        r.Status,
        r.Direction?.ToString() ?? "",
        r.Amount.ToString("F2", CultureInfo.InvariantCulture),
        r.Currency,
        r.BalanceAfter?.ToString("F2", CultureInfo.InvariantCulture) ?? "",
        r.CounterpartyAccountNumber ?? "",
        Escape(r.Description),
        r.FailureReason?.ToString() ?? "",
        r.CompletedAt?.ToString("O", CultureInfo.InvariantCulture) ?? "");

    private static string Escape(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return "";
        }

        // OWASP CSV injection: a leading ' stops spreadsheets from reading the cell as a formula.
        if (value[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
        {
            value = "'" + value;
        }

        // RFC 4180: quote fields containing a separator, quote or line break; double inner quotes.
        return value.IndexOfAny([',', '"', '\r', '\n']) >= 0 ? $"\"{value.Replace("\"", "\"\"")}\"" : value;
    }
}
