using System.Globalization;
using System.Security.Cryptography;

namespace FinancialTransfer.Domain.Services;

public static class TransactionNumberGenerator
{
    // Crockford base32: no I, L, O, U
    private const string Alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    private const int SuffixLength = 10;

    public static string Generate(DateOnly businessDate)
    {
        Span<char> suffix = stackalloc char[SuffixLength];
        for (var i = 0; i < SuffixLength; i++)
            suffix[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];

        return $"FT{businessDate.ToString("yyyyMMdd", CultureInfo.InvariantCulture)}{suffix}";
    }
}
