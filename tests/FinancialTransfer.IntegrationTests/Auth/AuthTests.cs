using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.IntegrationTests.Infrastructure;
using FinancialTransfer.WebAPI.Controllers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;

namespace FinancialTransfer.IntegrationTests.Auth;

public sealed class AuthTests : IntegrationTestBase
{
    private const string AdminEmail = FinancialTransferApiFactory.AdminEmail;
    private const string AdminPassword = FinancialTransferApiFactory.AdminPassword;

    // Cookies are handled by hand here, so a test can present an old (rotated) token again.
    private readonly HttpClient _client;

    public AuthTests(FinancialTransferApiFactory factory) : base(factory)
    {
        _client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = false
        });
    }

    public override ValueTask DisposeAsync()
    {
        _client.Dispose();
        return base.DisposeAsync();
    }

    [Fact]
    public async Task Login_AdminValidCredentials_ReturnsTokenAndSetsRefreshCookie()
    {
        var response = await LoginAsync(AdminEmail, AdminPassword);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var body = await response.Content.ReadAsStringAsync(CancellationToken);
        body.ShouldNotContain("refreshToken");
        var data = JsonDocument.Parse(body).RootElement.GetProperty("data");
        data.GetProperty("mustChangePassword").GetBoolean().ShouldBeFalse();
        data.GetProperty("user").GetProperty("role").GetString().ShouldBe("Admin");

        var jwt = new JsonWebToken(data.GetProperty("accessToken").GetString());
        jwt.Subject.ShouldBe(data.GetProperty("user").GetProperty("userId").GetString());
        jwt.GetClaim(AuthClaimTypes.Role).Value.ShouldBe("Admin");
        jwt.GetClaim(AuthClaimTypes.Email).Value.ShouldBe(AdminEmail);
        jwt.TryGetClaim(AuthClaimTypes.PasswordChangeRequired, out _).ShouldBeFalse();
        jwt.TryGetClaim(AuthClaimTypes.CustomerId, out _).ShouldBeFalse();

        var setCookie = response.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(AuthController.RefreshCookieName + "="));
        setCookie.ShouldContain("httponly", Case.Insensitive);
        setCookie.ShouldContain("secure", Case.Insensitive);
        setCookie.ShouldContain("samesite=strict", Case.Insensitive);
        setCookie.ShouldContain("path=/api/auth", Case.Insensitive);
        GetRefreshCookie(response).ShouldNotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task Login_OverPlainHttp_SetsRefreshCookieWithoutSecure()
    {
        // Local docker serves http; a Secure cookie there is dropped by Safari and the session ends on reload.
        using var http = Factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("http://localhost"),
            HandleCookies = false
        });

        var response = await http.PostAsJsonAsync("/api/auth/login", new { email = AdminEmail, password = AdminPassword }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var setCookie = response.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(AuthController.RefreshCookieName + "="));
        setCookie.ShouldNotContain("secure", Case.Insensitive);
        setCookie.ShouldContain("httponly", Case.Insensitive);
        setCookie.ShouldContain("samesite=strict", Case.Insensitive);
    }

    [Fact]
    public async Task Login_WrongPassword_Returns401InvalidCredentials()
    {
        var response = await LoginAsync(AdminEmail, "Wrong123!");

        await ShouldBeUnauthorizedAsync(response, ResponseMessages.InvalidCredentials);
    }

    [Fact]
    public async Task Login_UnknownEmail_Returns401SameMessage()
    {
        var response = await LoginAsync("nobody@test.local", AdminPassword);

        await ShouldBeUnauthorizedAsync(response, ResponseMessages.InvalidCredentials);
    }

    [Fact]
    public async Task Login_FiveWrongAttempts_LocksAccount()
    {
        for (var i = 0; i < 5; i++)
        {
            (await LoginAsync(AdminEmail, "Wrong123!")).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        }

        var response = await LoginAsync(AdminEmail, AdminPassword);

        await ShouldBeUnauthorizedAsync(response, ResponseMessages.InvalidCredentials);
    }

    [Fact]
    public async Task Refresh_ValidCookie_RotatesToken()
    {
        var oldToken = GetRefreshCookie(await LoginAsync(AdminEmail, AdminPassword))!;

        var response = await RefreshAsync(oldToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var newToken = GetRefreshCookie(response);
        newToken.ShouldNotBeNullOrWhiteSpace();
        newToken.ShouldNotBe(oldToken);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("accessToken").GetString().ShouldNotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task Refresh_ReusedRevokedToken_Returns401AndRevokesFamily()
    {
        var oldToken = GetRefreshCookie(await LoginAsync(AdminEmail, AdminPassword))!;
        var newToken = GetRefreshCookie(await RefreshAsync(oldToken))!;

        var reuse = await RefreshAsync(oldToken);

        await ShouldBeUnauthorizedAsync(reuse, ResponseMessages.InvalidRefreshToken);
        (await RefreshAsync(newToken)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        var activeTokens = await WithDbContextAsync(db => db.RefreshTokens.CountAsync(t => t.RevokedAt == null, CancellationToken));
        activeTokens.ShouldBe(0);
    }

    [Fact]
    public async Task Refresh_TokenRevokedByPasswordChangeElsewhere_Returns401WithoutRevokingNewSession()
    {
        var otherDeviceToken = GetRefreshCookie(await LoginAsync(AdminEmail, AdminPassword))!;
        await LoginAsAdminAsync();
        var changed = await Client.PostAsJsonAsync("/api/auth/change-password",
            new { currentPassword = AdminPassword, newPassword = "NewPass123!" }, CancellationToken);
        var newSessionToken = GetRefreshCookie(changed)!;

        var stale = await RefreshAsync(otherDeviceToken);

        await ShouldBeUnauthorizedAsync(stale, ResponseMessages.InvalidRefreshToken);
        (await RefreshAsync(newSessionToken)).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Refresh_TwoParallelRequestsWithSameToken_OnlyOneSucceeds()
    {
        var token = GetRefreshCookie(await LoginAsync(AdminEmail, AdminPassword))!;

        var responses = await Task.WhenAll(RefreshAsync(token), RefreshAsync(token));

        responses.Count(r => r.StatusCode == HttpStatusCode.OK).ShouldBe(1);
        responses.Count(r => r.StatusCode == HttpStatusCode.Unauthorized).ShouldBe(1);
    }

    [Fact]
    public async Task Refresh_WithoutCookie_Returns401()
    {
        var response = await _client.PostAsync("/api/auth/refresh", null, CancellationToken);

        await ShouldBeUnauthorizedAsync(response, ResponseMessages.InvalidRefreshToken);
    }

    [Fact]
    public async Task ProtectedEndpoint_WithoutToken_Returns401()
    {
        var response = await _client.GetAsync("/api/auth/me", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Me_ReturnsProfileWithRole()
    {
        var login = await LoginAsync(AdminEmail, AdminPassword);
        var accessToken = (await login.Content.ReadFromJsonAsync<JsonElement>(CancellationToken))
            .GetProperty("data").GetProperty("accessToken").GetString();
        var adminId = await WithDbContextAsync(db => db.Users.Where(u => u.Email == AdminEmail).Select(u => u.Id).SingleAsync(CancellationToken));

        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        var response = await _client.SendAsync(request, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        data.GetProperty("userId").GetGuid().ShouldBe(adminId);
        data.GetProperty("email").GetString().ShouldBe(AdminEmail);
        data.GetProperty("role").GetString().ShouldBe("Admin");
        data.GetProperty("customerId").ValueKind.ShouldBe(JsonValueKind.Null);
    }

    [Fact]
    public async Task Logout_WithCookie_RevokesTokenAndClearsCookie()
    {
        var token = GetRefreshCookie(await LoginAsync(AdminEmail, AdminPassword))!;

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/logout");
        request.Headers.Add("Cookie", $"{AuthController.RefreshCookieName}={token}");
        var response = await _client.SendAsync(request, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
        GetRefreshCookie(response).ShouldBe(string.Empty);
        (await RefreshAsync(token)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task ChangePassword_ValidRequest_ReturnsFreshTokensAndNewPasswordWorks()
    {
        await LoginAsAdminAsync();

        var response = await Client.PostAsJsonAsync("/api/auth/change-password",
            new { currentPassword = AdminPassword, newPassword = "NewPass123!" }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        GetRefreshCookie(response).ShouldNotBeNullOrWhiteSpace();
        (await LoginAsync(AdminEmail, AdminPassword)).StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        (await LoginAsync(AdminEmail, "NewPass123!")).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task ChangePassword_WrongCurrentPassword_Returns400()
    {
        await LoginAsAdminAsync();

        var response = await Client.PostAsJsonAsync("/api/auth/change-password",
            new { currentPassword = "Wrong123!", newPassword = "NewPass123!" }, CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        body.GetProperty("errors").TryGetProperty("currentPassword", out _).ShouldBeTrue();
    }

    [Fact]
    public async Task Login_OverRateLimit_Returns429()
    {
        await using var limited = Factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:Auth:PermitLimit", "2"));
        using var client = limited.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });

        HttpResponseMessage? last = null;
        for (var i = 0; i < 3; i++)
        {
            last = await client.PostAsJsonAsync("/api/auth/login", new { email = AdminEmail, password = "Wrong123!" }, CancellationToken);
        }

        last!.StatusCode.ShouldBe(HttpStatusCode.TooManyRequests);
    }

    private Task<HttpResponseMessage> LoginAsync(string email, string password) =>
        _client.PostAsJsonAsync("/api/auth/login", new { email, password }, CancellationToken);

    private Task<HttpResponseMessage> RefreshAsync(string token)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/refresh");
        request.Headers.Add("Cookie", $"{AuthController.RefreshCookieName}={token}");
        return _client.SendAsync(request, CancellationToken);
    }

    // Value of the ft_refresh Set-Cookie header; empty string when the cookie is being deleted.
    private static string? GetRefreshCookie(HttpResponseMessage response)
    {
        if (!response.Headers.TryGetValues("Set-Cookie", out var cookies)) return null;

        var prefix = AuthController.RefreshCookieName + "=";
        var cookie = cookies.FirstOrDefault(c => c.StartsWith(prefix, StringComparison.Ordinal));
        return cookie?[prefix.Length..].Split(';')[0];
    }

    private static async Task ShouldBeUnauthorizedAsync(HttpResponseMessage response, string expectedTitle)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        body.GetProperty("title").GetString().ShouldBe(expectedTitle);
    }
}
