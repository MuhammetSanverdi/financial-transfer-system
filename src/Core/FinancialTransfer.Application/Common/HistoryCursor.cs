using System.Buffers.Text;
using System.Text.Json;

namespace FinancialTransfer.Application.Common;

// Position of the last returned row: its sort key and id. Opaque to clients (base64url JSON).
public sealed record HistoryCursor(HistorySortBy SortBy, SortDirection SortDirection, DateTime? CreatedAt, decimal? Amount, Guid Id)
{
    public string Encode() => Base64Url.EncodeToString(JsonSerializer.SerializeToUtf8Bytes(this));

    public static bool TryDecode(string value, out HistoryCursor? cursor)
    {
        cursor = null;
        try
        {
            var decoded = JsonSerializer.Deserialize<HistoryCursor>(Base64Url.DecodeFromChars(value));
            if (decoded is not null && decoded.IsWellFormed())
            {
                cursor = decoded;
            }
        }
        catch (Exception ex) when (ex is FormatException or JsonException)
        {
        }

        return cursor is not null;
    }

    // The key for the sort must be present; a non-UTC time would be rejected by the database driver.
    private bool IsWellFormed() =>
        Id != Guid.Empty
        && Enum.IsDefined(SortDirection)
        && SortBy switch
        {
            HistorySortBy.CreatedAt => CreatedAt is { Kind: DateTimeKind.Utc },
            HistorySortBy.Amount => Amount is not null,
            _ => false
        };
}
