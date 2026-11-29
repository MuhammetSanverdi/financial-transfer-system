using System.Security.Cryptography;

namespace FinancialTransfer.Domain.Services;

public static class AccountNumberGenerator
{
    private const int Length = 16;

    public static string Generate()
    {
        Span<char> digits = stackalloc char[Length];
        digits[0] = (char)('0' + RandomNumberGenerator.GetInt32(1, 10));
        for (var i = 1; i < Length - 1; i++)
            digits[i] = (char)('0' + RandomNumberGenerator.GetInt32(10));

        digits[^1] = (char)('0' + CalculateCheckDigit(digits[..^1]));
        return new string(digits);
    }

    public static bool IsValid(string? accountNumber) =>
        accountNumber?.Length == Length
        && accountNumber[0] != '0'
        && !accountNumber.AsSpan().ContainsAnyExceptInRange('0', '9')
        && CalculateCheckDigit(accountNumber.AsSpan(..^1)) == accountNumber[^1] - '0';

    // Luhn: from the right, every second digit (starting with the last payload digit) is doubled.
    private static int CalculateCheckDigit(ReadOnlySpan<char> payload)
    {
        var sum = 0;
        for (var i = payload.Length - 1; i >= 0; i -= 2)
        {
            var doubled = (payload[i] - '0') * 2;
            sum += doubled > 9 ? doubled - 9 : doubled;

            if (i > 0)
                sum += payload[i - 1] - '0';
        }
        return (10 - sum % 10) % 10;
    }
}
