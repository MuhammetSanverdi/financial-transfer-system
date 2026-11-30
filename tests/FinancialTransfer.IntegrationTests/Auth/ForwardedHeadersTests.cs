using System.Net;
using System.Net.Http.Json;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Auth;

public sealed class ForwardedHeadersTests(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task AuthRateLimit_WithForwardedHeadersEnabled_PartitionsByForwardedClientIp()
    {
        await using var host = CreateHost(enabled: true);
        using var client = CreateClient(host);

        (await LoginAttemptsAsync(client, "10.0.0.1", 3)).ShouldBe(
            [HttpStatusCode.Unauthorized, HttpStatusCode.Unauthorized, HttpStatusCode.TooManyRequests]);
        (await LoginAttemptsAsync(client, "10.0.0.2", 1)).ShouldBe([HttpStatusCode.Unauthorized]);
    }

    [Fact]
    public async Task AuthRateLimit_WithForwardedHeadersDisabled_IgnoresHeader()
    {
        await using var host = CreateHost(enabled: false);
        using var client = CreateClient(host);

        await LoginAttemptsAsync(client, "10.0.0.1", 3);
        (await LoginAttemptsAsync(client, "10.0.0.2", 1)).ShouldBe([HttpStatusCode.TooManyRequests]);
    }

    private WebApplicationFactory<Program> CreateHost(bool enabled) =>
        Factory.WithWebHostBuilder(b =>
        {
            b.UseSetting("RateLimiting:Auth:PermitLimit", "2");
            b.UseSetting("ForwardedHeaders:Enabled", enabled.ToString());
            b.UseSetting("ForwardedHeaders:KnownNetworks:0", "127.0.0.0/8");
            b.UseSetting("ForwardedHeaders:KnownNetworks:1", "::1/128");
            b.ConfigureTestServices(s => s.AddTransient<IStartupFilter, LoopbackRemoteAddressFilter>());
        });

    private static HttpClient CreateClient(WebApplicationFactory<Program> host) =>
        host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });

    private async Task<List<HttpStatusCode>> LoginAttemptsAsync(HttpClient client, string forwardedFor, int count)
    {
        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < count; i++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
            {
                Content = JsonContent.Create(new { email = FinancialTransferApiFactory.AdminEmail, password = "Wrong123!" })
            };
            request.Headers.Add("X-Forwarded-For", forwardedFor);
            statuses.Add((await client.SendAsync(request, CancellationToken)).StatusCode);
        }

        return statuses;
    }

    // TestServer leaves RemoteIpAddress null; give it the loopback address a real proxy connection would have.
    private sealed class LoopbackRemoteAddressFilter : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use((context, nextMiddleware) =>
            {
                context.Connection.RemoteIpAddress ??= IPAddress.Loopback;
                return nextMiddleware(context);
            });
            next(app);
        };
    }
}
