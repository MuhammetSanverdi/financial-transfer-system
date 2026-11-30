using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.IntegrationTests.Infrastructure;

namespace FinancialTransfer.IntegrationTests.Host;

public sealed class HostTests(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    [Fact]
    public async Task Health_WhenDatabaseUp_Returns200()
    {
        var response = await Client.GetAsync("/health", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task UnknownRoute_Returns404ProblemDetails()
    {
        var response = await Client.GetAsync("/api/does-not-exist", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        response.Content.Headers.ContentType?.MediaType.ShouldBe("application/problem+json");
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken);
        body.GetProperty("status").GetInt32().ShouldBe(404);
        body.TryGetProperty("traceId", out _).ShouldBeTrue();
    }

    [Fact]
    public async Task OpenApiDocument_IsServed()
    {
        var response = await Client.GetAsync("/openapi/v1.json", CancellationToken);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadAsStringAsync(CancellationToken)).ShouldContain("bearer");
    }
}
