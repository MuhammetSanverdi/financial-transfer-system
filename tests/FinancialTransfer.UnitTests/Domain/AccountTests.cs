using FinancialTransfer.Domain.Common;
using FinancialTransfer.Domain.Concrete;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class AccountTests
{
    private static readonly DateTime Now = new(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc);

    private static Account NewAccount(Currency currency = Currency.TRY) =>
        Account.Open(Guid.NewGuid(), "Main", currency, "1234567890123452", Now);

    [Fact]
    public void AccountOpen_ValidInput_StartsActiveWithZeroBalance()
    {
        var account = NewAccount();

        account.Balance.ShouldBe(0m);
        account.Status.ShouldBe(AccountStatus.Active);
        account.DataStatus.ShouldBe(DataStatus.Created);
        account.CreatedAt.ShouldBe(Now);
    }

    [Fact]
    public void AccountDebit_InsufficientBalance_ReturnsInsufficientFunds()
    {
        var account = NewAccount();
        account.Credit(100m, Now);

        account.CheckDebit(100.01m, Currency.TRY).ShouldBe(TransactionFailureReason.InsufficientFunds);
    }

    [Fact]
    public void AccountCheckDebit_SufficientBalance_ReturnsNull()
    {
        var account = NewAccount();
        account.Credit(100m, Now);

        account.CheckDebit(100m, Currency.TRY).ShouldBeNull();
    }

    [Fact]
    public void AccountCheckDebit_PassiveWithOtherFailures_ReturnsAccountPassiveFirst()
    {
        var account = NewAccount();
        account.Deactivate(Now);

        account.CheckDebit(10m, Currency.USD).ShouldBe(TransactionFailureReason.AccountPassive);
    }

    [Fact]
    public void AccountDebit_PartialAmount_KeepsDecimalPrecision()
    {
        var account = NewAccount();
        account.Credit(100m, Now);
        account.Debit(30.25m, Now);
        account.Debit(0.01m, Now);

        account.Balance.ShouldBe(69.74m);
    }

    [Fact]
    public void AccountDebit_ExactBalance_LeavesZero()
    {
        var account = NewAccount();
        account.Credit(100m, Now);

        account.Debit(100m, Now);

        account.Balance.ShouldBe(0m);
    }

    [Fact]
    public void AccountDebit_PassiveAccount_ReturnsAccountPassive()
    {
        var account = NewAccount();
        account.Credit(100m, Now);
        account.Deactivate(Now);

        account.CheckDebit(10m, Currency.TRY).ShouldBe(TransactionFailureReason.AccountPassive);
    }

    [Fact]
    public void AccountDebit_DifferentCurrency_ReturnsCurrencyMismatch()
    {
        var account = NewAccount();
        account.Credit(100m, Now);

        account.CheckDebit(10m, Currency.USD).ShouldBe(TransactionFailureReason.CurrencyMismatch);
    }

    [Fact]
    public void AccountCredit_DifferentCurrency_ReturnsCurrencyMismatch()
    {
        NewAccount().CheckCredit(Currency.EUR).ShouldBe(TransactionFailureReason.CurrencyMismatch);
    }

    [Fact]
    public void AccountCredit_PassiveAccount_ReturnsAccountPassive()
    {
        var account = NewAccount();
        account.Deactivate(Now);

        account.CheckCredit(Currency.TRY).ShouldBe(TransactionFailureReason.AccountPassive);
    }

    [Fact]
    public void AccountCredit_ValidRequest_ReturnsNull()
    {
        NewAccount().CheckCredit(Currency.TRY).ShouldBeNull();
    }

    [Fact]
    public void AccountDebit_WhenCheckFails_Throws()
    {
        var account = NewAccount();

        Should.Throw<InvalidOperationException>(() => account.Debit(1m, Now));
        account.Balance.ShouldBe(0m);
    }

    [Fact]
    public void AccountCredit_WhenPassive_Throws()
    {
        var account = NewAccount();
        account.Deactivate(Now);

        Should.Throw<InvalidOperationException>(() => account.Credit(1m, Now));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    public void AccountCreditAndDebit_NonPositiveAmount_Throws(int amount)
    {
        var account = NewAccount();
        account.Credit(10m, Now);

        Should.Throw<InvalidOperationException>(() => account.Credit(amount, Now));
        Should.Throw<InvalidOperationException>(() => account.Debit(amount, Now));
    }

    [Fact]
    public void AccountCredit_ValidAmount_IncreasesBalanceAndSetsUpdated()
    {
        var account = NewAccount();
        var later = Now.AddMinutes(1);

        account.Credit(25.5m, later);

        account.Balance.ShouldBe(25.5m);
        account.UpdatedAt.ShouldBe(later);
        account.DataStatus.ShouldBe(DataStatus.Updated);
    }

    [Fact]
    public void AccountDeactivate_SetsPassiveAndUpdatedAt()
    {
        var account = NewAccount();
        var later = Now.AddMinutes(1);

        account.Deactivate(later);

        account.Status.ShouldBe(AccountStatus.Passive);
        account.UpdatedAt.ShouldBe(later);
    }

    [Fact]
    public void AccountActivate_AfterDeactivate_SetsActive()
    {
        var account = NewAccount();
        account.Deactivate(Now);

        account.Activate(Now.AddMinutes(1));

        account.Status.ShouldBe(AccountStatus.Active);
        account.UpdatedAt.ShouldBe(Now.AddMinutes(1));
    }

    [Theory]
    [InlineData("", "1234567890123452")]
    [InlineData("Main", " ")]
    public void AccountOpen_BlankRequiredField_Throws(string name, string accountNumber)
    {
        Should.Throw<ArgumentException>(() => Account.Open(Guid.NewGuid(), name, Currency.TRY, accountNumber, Now));
    }
}
