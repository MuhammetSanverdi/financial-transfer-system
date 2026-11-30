using System.ComponentModel.DataAnnotations;

namespace FinancialTransfer.Infrastructure.TokenService;

public sealed class TokenSettings
{
    public const string SectionName = "Jwt";
    public const int MinSigningKeyBytes = 32;

    [Required]
    public string Issuer { get; set; } = string.Empty;

    [Required]
    public string Audience { get; set; } = string.Empty;

    // HMAC-SHA256 needs at least a 256-bit key; never committed to the base appsettings.json.
    [Required]
    public string SigningKey { get; set; } = string.Empty;

    [Range(1, 60)]
    public int AccessTokenMinutes { get; set; } = 15;

    [Range(1, 90)]
    public int RefreshTokenDays { get; set; } = 7;
}
