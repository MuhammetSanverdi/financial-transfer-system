using FinancialTransfer.Domain.Common;
using FinancialTransfer.Domain.Concrete;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class CustomerTests
{
    private static readonly DateTime Now = new(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void CustomerCreate_ValidInput_SetsFieldsAndCreatedStatus()
    {
        var userId = Guid.NewGuid();

        var customer = Customer.Create("Ahmet", "Yılmaz", "12345678901", "a@b.com", "5551234567", userId, Now);

        customer.FirstName.ShouldBe("Ahmet");
        customer.LastName.ShouldBe("Yılmaz");
        customer.IdentityNumber.ShouldBe("12345678901");
        customer.Email.ShouldBe("a@b.com");
        customer.PhoneNumber.ShouldBe("5551234567");
        customer.AppUserId.ShouldBe(userId);
        customer.FullName.ShouldBe("Ahmet Yılmaz");
        customer.DataStatus.ShouldBe(DataStatus.Created);
        customer.CreatedAt.ShouldBe(Now);
        customer.Accounts.ShouldBeEmpty();
    }

    [Fact]
    public void CustomerUpdate_ValidInput_ChangesFieldsAndSetsUpdated()
    {
        var customer = Customer.Create("Ahmet", "Yılmaz", "12345678901", "a@b.com", "5551234567", Guid.NewGuid(), Now);
        var later = Now.AddHours(1);

        customer.Update("Mehmet", "Kaya", "m@k.com", "5559999999", later);

        customer.FirstName.ShouldBe("Mehmet");
        customer.LastName.ShouldBe("Kaya");
        customer.Email.ShouldBe("m@k.com");
        customer.PhoneNumber.ShouldBe("5559999999");
        customer.IdentityNumber.ShouldBe("12345678901");
        customer.UpdatedAt.ShouldBe(later);
        customer.DataStatus.ShouldBe(DataStatus.Updated);
    }

    [Theory]
    [InlineData("", "Yılmaz", "12345678901", "a@b.com", "5551234567")]
    [InlineData("Ahmet", " ", "12345678901", "a@b.com", "5551234567")]
    [InlineData("Ahmet", "Yılmaz", "", "a@b.com", "5551234567")]
    [InlineData("Ahmet", "Yılmaz", "12345678901", "  ", "5551234567")]
    [InlineData("Ahmet", "Yılmaz", "12345678901", "a@b.com", "")]
    public void CustomerCreate_BlankRequiredField_Throws(string firstName, string lastName, string identityNumber,
        string email, string phoneNumber)
    {
        Should.Throw<ArgumentException>(() =>
            Customer.Create(firstName, lastName, identityNumber, email, phoneNumber, Guid.NewGuid(), Now));
    }

    [Theory]
    [InlineData("", "Kaya", "m@k.com", "5559999999")]
    [InlineData("Mehmet", "", "m@k.com", "5559999999")]
    [InlineData("Mehmet", "Kaya", " ", "5559999999")]
    [InlineData("Mehmet", "Kaya", "m@k.com", "")]
    public void CustomerUpdate_BlankRequiredField_ThrowsAndKeepsValues(string firstName, string lastName,
        string email, string phoneNumber)
    {
        var customer = Customer.Create("Ahmet", "Yılmaz", "12345678901", "a@b.com", "5551234567", Guid.NewGuid(), Now);

        Should.Throw<ArgumentException>(() => customer.Update(firstName, lastName, email, phoneNumber, Now));
        customer.FullName.ShouldBe("Ahmet Yılmaz");
        customer.Email.ShouldBe("a@b.com");
    }
}
