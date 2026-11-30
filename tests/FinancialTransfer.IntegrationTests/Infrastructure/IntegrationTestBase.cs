using FinancialTransfer.Persistence.Context;
using Microsoft.Extensions.DependencyInjection;

namespace FinancialTransfer.IntegrationTests.Infrastructure;

[Collection("Api")]
public abstract class IntegrationTestBase(FinancialTransferApiFactory factory) : IAsyncLifetime
{
    protected HttpClient Client { get; } = factory.CreateClient();

    protected static CancellationToken CancellationToken => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await ResetAsync();

    public ValueTask DisposeAsync()
    {
        Client.Dispose();
        GC.SuppressFinalize(this);
        return ValueTask.CompletedTask;
    }

    protected Task ResetAsync() =>
        WithDbContextAsync(async dbContext =>
        {
            await DatabaseReset.ResetAsync(dbContext, CancellationToken);
            return true;
        });

    protected async Task<T> WithDbContextAsync<T>(Func<FinancialTransferDbContext, Task<T>> action)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<FinancialTransferDbContext>();
        return await action(dbContext);
    }
}
