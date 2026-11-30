using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Persistence.Context;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Infrastructure;

[Collection("Api")]
public abstract class IntegrationTestBase(FinancialTransferApiFactory factory) : IAsyncLifetime
{
    // https: the refresh cookie is Secure, so it is only stored and sent over https.
    protected HttpClient Client { get; } = factory.CreateClient(new WebApplicationFactoryClientOptions
    {
        BaseAddress = new Uri("https://localhost")
    });

    protected FinancialTransferApiFactory Factory => factory;

    protected static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await ResetAsync();

    public virtual ValueTask DisposeAsync()
    {
        Client.Dispose();
        GC.SuppressFinalize(this);
        return ValueTask.CompletedTask;
    }

    protected async Task ResetAsync()
    {
        await using var scope = factory.Services.CreateAsyncScope();
        await DatabaseReset.ResetAsync(scope.ServiceProvider, CancellationToken);
    }

    // Logs in and sets the bearer token on Client; returns the login response "data" element.
    protected async Task<JsonElement> LoginAsAsync(string email, string password)
    {
        var response = await Client.PostAsJsonAsync("/api/auth/login", new { email, password }, CancellationToken);
        response.EnsureSuccessStatusCode();
        var data = (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");
        Client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", data.GetProperty("accessToken").GetString());
        return data;
    }

    protected Task<JsonElement> LoginAsAdminAsync() => LoginAsAsync(FinancialTransferApiFactory.AdminEmail, FinancialTransferApiFactory.AdminPassword);

    protected async Task<T> WithDbContextAsync<T>(Func<FinancialTransferDbContext, Task<T>> action)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<FinancialTransferDbContext>();
        return await action(dbContext);
    }
}
