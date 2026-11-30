using System.Text.Json.Serialization;
using FinancialTransfer.Application.Common;

namespace FinancialTransfer.Application.Features.Commands.Login;

public sealed record LoginCommandResponse(string AccessToken, DateTime ExpiresAt, bool MustChangePassword, UserProfileResponse User)
{
    // Sent only as an HttpOnly cookie, never in the JSON body.
    [JsonIgnore]
    public string RefreshToken { get; init; } = string.Empty;

    [JsonIgnore]
    public DateTime RefreshTokenExpiresAt { get; init; }
}
