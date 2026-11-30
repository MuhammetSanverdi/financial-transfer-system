using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using FinancialTransfer.Domain.Enums;
using FinancialTransfer.IntegrationTests.Infrastructure;
using FinancialTransfer.IntegrationTests.Transactions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.IntegrationTests.Concurrency;

public sealed class ConcurrencyTests(FinancialTransferApiFactory factory) : MoneyTestBase(factory)
{
    [Fact]
    public async Task ConcurrentWithdrawals_OnOneAccount_NeverOverdraw()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await FundAsync(account.Id, 1000m);
        await SignInAsCustomerAsync("ada@test.local");

        var responses = await Task.WhenAll(Enumerable.Range(0, 50).Select(_ => WithdrawAsync(account.Id, 100m)));

        responses.Count(r => r.StatusCode == HttpStatusCode.Created).ShouldBe(10);
        var rejected = responses.Where(r => r.StatusCode == HttpStatusCode.UnprocessableEntity).ToList();
        rejected.Count.ShouldBe(40);
        foreach (var response in rejected)
        {
            (await FailureReasonAsync(response)).ShouldBe("InsufficientFunds");
        }

        responses.ShouldNotContain(r => (int)r.StatusCode >= 500);
        (await GetBalanceAsync(account.Id)).ShouldBe(0m);
        (await GetLedgerBalanceAsync(account.Id)).ShouldBe(0m);
    }

    [Fact]
    public async Task ConcurrentCrossTransfers_ConserveTotalMoney()
    {
        var ada1 = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        var ada2 = await OpenSecondAccountAsync(ada1.Id);
        var bob1 = await CreateCustomerWithAccountAsync("bob@test.local", "10987654321");
        var bob2 = await OpenSecondAccountAsync(bob1.Id);
        TestAccount[] accounts = [ada1, ada2, bob1, bob2];
        foreach (var account in accounts)
        {
            await FundAsync(account.Id, 1000m);
        }

        using var adaClient = await CreateSignedInClientAsync("ada@test.local");
        using var bobClient = await CreateSignedInClientAsync("bob@test.local");
        HttpClient OwnerClient(TestAccount account) => account == ada1 || account == ada2 ? adaClient : bobClient;

        // Fixed seed: a failing run can be replayed with the same transfer set.
        var random = new Random(20261130);
        var transfers = Enumerable.Range(0, 200).Select(_ =>
        {
            var source = accounts[random.Next(accounts.Length)];
            var target = accounts.Where(a => a != source).ElementAt(random.Next(accounts.Length - 1));
            return (Source: source, Target: target, Amount: (decimal)random.Next(1, 301));
        }).ToList();

        var responses = await Task.WhenAll(transfers.Select(t => PostMoneyAsync(OwnerClient(t.Source), "transfers",
            new { sourceAccountId = t.Source.Id, targetAccountNumber = t.Target.Number, amount = t.Amount, description = "load" }, NewKey())));

        responses.ShouldNotContain(r => (int)r.StatusCode >= 500);
        responses.ShouldAllBe(r => r.StatusCode == HttpStatusCode.Created || r.StatusCode == HttpStatusCode.UnprocessableEntity);
        var total = 0m;
        foreach (var account in accounts)
        {
            var balance = await GetBalanceAsync(account.Id);
            balance.ShouldBeGreaterThanOrEqualTo(0m);
            (await GetLedgerBalanceAsync(account.Id)).ShouldBe(balance);
            total += balance;
        }

        total.ShouldBe(4000m);
        var stored = (await GetTransactionsAsync()).Where(t => t.Type == TransactionType.Transfer).ToList();
        stored.Count(t => t.Status is TransactionStatus.Completed or TransactionStatus.Failed).ShouldBe(200);
        stored.Count(t => t.Status == TransactionStatus.Completed).ShouldBe(responses.Count(r => r.StatusCode == HttpStatusCode.Created));
    }

    [Fact]
    public async Task ConcurrentSameIdempotencyKey_ExecutesExactlyOnce()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        await SignInAsCustomerAsync("ada@test.local");
        var key = NewKey();

        var responses = await Task.WhenAll(Enumerable.Range(0, 20).Select(_ => DepositAsync(account.Id, 50m, key)));

        responses.ShouldAllBe(r => r.StatusCode == HttpStatusCode.Created);
        var numbers = new HashSet<string>();
        foreach (var response in responses)
        {
            numbers.Add((await ReadDataAsync(response)).GetProperty("transactionNumber").GetString()!);
        }

        numbers.Count.ShouldBe(1);
        (await GetBalanceAsync(account.Id)).ShouldBe(50m);
        (await GetTransactionsAsync()).ShouldHaveSingleItem();
        (await GetLedgerEntriesAsync(account.Id)).ShouldHaveSingleItem();
    }

    [Fact]
    public async Task ConcurrentDepositAndDeactivate_IsConsistent()
    {
        var account = await CreateCustomerWithAccountAsync("ada@test.local", "12345678901");
        using var adminClient = await CreateSignedInClientAsync(FinancialTransferApiFactory.AdminEmail, FinancialTransferApiFactory.AdminPassword);
        await SignInAsCustomerAsync("ada@test.local");

        var deposits = Enumerable.Range(0, 30).Select(_ => DepositAsync(account.Id, 10m)).ToList();
        // Deactivate once the first deposit is done, so it lands in the middle of the stream.
        await Task.WhenAny(deposits);
        var statusResponse = await adminClient.PatchAsJsonAsync($"/api/accounts/{account.Id}/status", new { status = "Passive" }, CancellationToken);
        var responses = await Task.WhenAll(deposits);

        statusResponse.StatusCode.ShouldBe(HttpStatusCode.OK);
        responses.ShouldAllBe(r => r.StatusCode == HttpStatusCode.Created || r.StatusCode == HttpStatusCode.UnprocessableEntity);

        var ledger = await GetLedgerEntriesAsync(account.Id);
        foreach (var response in responses)
        {
            if (response.StatusCode == HttpStatusCode.Created)
            {
                var transactionId = (await ReadDataAsync(response)).GetProperty("transactionId").GetGuid();
                ledger.ShouldContain(e => e.TransactionId == transactionId);
            }
            else
            {
                (await FailureReasonAsync(response)).ShouldBe("AccountPassive");
            }
        }

        var created = responses.Count(r => r.StatusCode == HttpStatusCode.Created);
        ledger.Count.ShouldBe(created);
        var balance = await GetBalanceAsync(account.Id);
        balance.ShouldBe(created * 10m);
        (await GetLedgerBalanceAsync(account.Id)).ShouldBe(balance);

        (await WithDbContextAsync(db => db.Accounts.AsNoTracking().Where(a => a.Id == account.Id).Select(a => a.Status).SingleAsync(CancellationToken)))
            .ShouldBe(AccountStatus.Passive);
    }

    private async Task<TestAccount> OpenSecondAccountAsync(Guid firstAccountId)
    {
        var customerId = await WithDbContextAsync(db => db.Accounts.AsNoTracking()
            .Where(a => a.Id == firstAccountId).Select(a => a.CustomerId).SingleAsync(CancellationToken));
        await LoginAsAdminAsync();
        var response = await Client.PostAsJsonAsync($"/api/customers/{customerId}/accounts", new { name = "Savings", currency = "TRY" }, CancellationToken);
        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        var data = await ReadDataAsync(response);
        return new TestAccount(data.GetProperty("id").GetGuid(), data.GetProperty("accountNumber").GetString()!);
    }

    // A separate client per user, so parallel requests do not share Client's bearer header.
    private async Task<HttpClient> CreateSignedInClientAsync(string email, string? password = null)
    {
        var login = password is null ? await SignInAsCustomerAsync(email) : await LoginAsAsync(email, password);
        var client = Factory.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.GetProperty("accessToken").GetString());
        return client;
    }

    private Task<decimal> GetLedgerBalanceAsync(Guid accountId) =>
        WithDbContextAsync(db => db.LedgerEntries.AsNoTracking()
            .Where(e => e.AccountId == accountId)
            .SumAsync(e => e.Direction == EntryDirection.Credit ? e.Amount : -e.Amount, CancellationToken));

    private static async Task<string?> FailureReasonAsync(HttpResponseMessage response) =>
        (await ReadDataAsync(response)).GetProperty("failureReason").GetString();
}
