using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.IntegrationTests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.IntegrationTests.Transactions;

public abstract class MoneyTestBase(FinancialTransferApiFactory factory) : IntegrationTestBase(factory)
{
    protected const string IdempotencyKeyHeader = "Idempotency-Key";
    private const string InitialPassword = "Initial123!";
    private const string Password = "Changed123!";

    protected sealed record TestAccount(Guid Id, string Number);

    // Signs in as admin, creates the customer and one account; the client stays signed in as admin.
    protected async Task<TestAccount> CreateCustomerWithAccountAsync(string email, string identityNumber, string currency = "TRY")
    {
        await LoginAsAdminAsync();
        var customer = await Client.PostAsJsonAsync("/api/customers",
            new { firstName = "Test", lastName = "User", identityNumber, email, phoneNumber = "+905551234567", initialPassword = InitialPassword }, CancellationToken);
        customer.EnsureSuccessStatusCode();
        var customerId = (await ReadDataAsync(customer)).GetProperty("id").GetGuid();

        var account = await Client.PostAsJsonAsync($"/api/customers/{customerId}/accounts", new { name = "Main", currency }, CancellationToken);
        account.StatusCode.ShouldBe(HttpStatusCode.Created);
        var data = await ReadDataAsync(account);
        return new TestAccount(data.GetProperty("id").GetGuid(), data.GetProperty("accountNumber").GetString()!);
    }

    // Completes the forced password change and signs in with the final password; returns the login "data".
    protected async Task<JsonElement> SignInAsCustomerAsync(string email)
    {
        await LoginAsAsync(email, InitialPassword);
        (await Client.PostAsJsonAsync("/api/auth/change-password",
            new { currentPassword = InitialPassword, newPassword = Password }, CancellationToken)).EnsureSuccessStatusCode();
        return await LoginAsCustomerAsync(email);
    }

    // For a customer that already completed the password change.
    protected Task<JsonElement> LoginAsCustomerAsync(string email) => LoginAsAsync(email, Password);

    protected Task<HttpResponseMessage> PostMoneyAsync(string resource, object body, string? idempotencyKey) =>
        PostMoneyAsync(Client, resource, body, idempotencyKey);

    protected static Task<HttpResponseMessage> PostMoneyAsync(HttpClient client, string resource, object body, string? idempotencyKey)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, $"/api/transactions/{resource}") { Content = JsonContent.Create(body) };
        if (idempotencyKey is not null)
        {
            request.Headers.Add(IdempotencyKeyHeader, idempotencyKey);
        }

        return client.SendAsync(request, CancellationToken);
    }

    protected Task<HttpResponseMessage> DepositAsync(Guid accountId, decimal amount, string? idempotencyKey = null) =>
        PostMoneyAsync("deposits", new { accountId, amount }, idempotencyKey ?? NewKey());

    protected Task<HttpResponseMessage> WithdrawAsync(Guid accountId, decimal amount, string? idempotencyKey = null) =>
        PostMoneyAsync("withdrawals", new { accountId, amount }, idempotencyKey ?? NewKey());

    protected Task<HttpResponseMessage> TransferAsync(Guid sourceAccountId, string targetAccountNumber, decimal amount, string? idempotencyKey = null) =>
        PostMoneyAsync("transfers", new { sourceAccountId, targetAccountNumber, amount, description = "rent" }, idempotencyKey ?? NewKey());

    // Signs in as admin and funds the account; the client stays signed in as admin.
    protected async Task FundAsync(Guid accountId, decimal amount)
    {
        await LoginAsAdminAsync();
        (await DepositAsync(accountId, amount)).StatusCode.ShouldBe(HttpStatusCode.Created);
    }

    protected async Task SetStatusAsync(Guid accountId, string status)
    {
        await LoginAsAdminAsync();
        (await Client.PatchAsJsonAsync($"/api/accounts/{accountId}/status", new { status }, CancellationToken)).EnsureSuccessStatusCode();
    }

    protected static string NewKey() => Guid.NewGuid().ToString();

    protected static async Task<JsonElement> ReadDataAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonElement>(CancellationToken)).GetProperty("data");

    protected Task<decimal> GetBalanceAsync(Guid accountId) =>
        WithDbContextAsync(db => db.Accounts.AsNoTracking().Where(a => a.Id == accountId).Select(a => a.Balance).SingleAsync(CancellationToken));

    protected Task<List<FinancialTransaction>> GetTransactionsAsync() =>
        WithDbContextAsync(db => db.FinancialTransactions.AsNoTracking().OrderBy(t => t.CreatedAt).ToListAsync(CancellationToken));

    protected Task<List<LedgerEntry>> GetLedgerEntriesAsync(Guid accountId) =>
        WithDbContextAsync(db => db.LedgerEntries.AsNoTracking().Where(e => e.AccountId == accountId).OrderBy(e => e.CreatedAt).ToListAsync(CancellationToken));
}
