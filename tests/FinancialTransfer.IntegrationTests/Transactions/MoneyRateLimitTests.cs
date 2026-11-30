using System.Net;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace FinancialTransfer.IntegrationTests.Transactions;

public sealed class MoneyRateLimitTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    [Fact]
    public async Task RateLimit_ExceedingMoneyLimit_Returns429()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        // A second host on the same database with a low limit; the shared factory keeps its high limit.
        await using var limitedFactory = Factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:Money:PermitLimit", "3"));
        using var client = limitedFactory.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        client.DefaultRequestHeaders.Authorization = Client.DefaultRequestHeaders.Authorization;

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 4; i++)
        {
            var response = await PostMoneyAsync(client, "deposits", new { accountId = account.Id, amount = 1m }, NewKey());
            statuses.Add(response.StatusCode);
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                response.Content.Headers.ContentType?.MediaType.ShouldBe("application/problem+json");
            }
        }

        statuses.ShouldBe([HttpStatusCode.Created, HttpStatusCode.Created, HttpStatusCode.Created, HttpStatusCode.TooManyRequests]);
    }
}
