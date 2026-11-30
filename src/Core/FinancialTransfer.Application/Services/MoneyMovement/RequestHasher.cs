using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Services.MoneyMovement;

// Fingerprint of a money request, stored as RequestHash to detect an idempotency key reused with a different payload.
public static class RequestHasher
{
    public static string Hash(TransactionType type, Guid? sourceAccountId, Guid? targetAccountId, decimal amount, string? description)
    {
        var raw = string.Create(CultureInfo.InvariantCulture,
            $"{type}|{sourceAccountId}|{targetAccountId}|{amount:F2}|{description}");

        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    }

    // Items keep their request order: a reordered batch is a different request.
    public static string HashBatch(Guid sourceAccountId, IReadOnlyList<(Guid TargetAccountId, decimal Amount)> items, string? description)
    {
        var itemsPart = string.Join(';', items.Select(i => string.Create(CultureInfo.InvariantCulture, $"{i.TargetAccountId}:{i.Amount:F2}")));
        var raw = string.Create(CultureInfo.InvariantCulture, $"Batch|{sourceAccountId}|{itemsPart}|{description}");

        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    }
}
