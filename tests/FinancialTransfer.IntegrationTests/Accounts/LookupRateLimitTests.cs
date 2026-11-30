using System.Net;
using FinancialTransfer.IntegrationTests.Infrastructure;
using FinancialTransfer.IntegrationTests.Transactions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace FinancialTransfer.IntegrationTests.Accounts;

public sealed class LookupRateLimitTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    [Fact]
    public async Task RateLimit_ExceedingLookupLimit_Returns429()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        // A second host on the same database with a low limit; the shared factory keeps its high limit.
        await using var limitedFactory = Factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:Lookup:PermitLimit", "2"));
        using var client = limitedFactory.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        client.DefaultRequestHeaders.Authorization = Client.DefaultRequestHeaders.Authorization;

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 3; i++)
        {
            var response = await client.GetAsync($"/api/accounts/lookup?accountNumber={account.Number}", CancellationToken);
            statuses.Add(response.StatusCode);
        }

        statuses.ShouldBe([HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.TooManyRequests]);
    }
}
