using FinancialTransfer.Domain.Common;

namespace FinancialTransfer.Domain.Concrete;

public class Customer : SQLEntity
{
    public string FirstName { get; private set; } = string.Empty;
    public string LastName { get; private set; } = string.Empty;
    public string IdentityNumber { get; private set; } = string.Empty;
    public string Email { get; private set; } = string.Empty;
    public string PhoneNumber { get; private set; } = string.Empty;
    public Guid AppUserId { get; private set; }
    public ICollection<Account> Accounts { get; private set; } = new List<Account>();

    public string FullName => $"{FirstName} {LastName}";

    protected Customer() { }

    public static Customer Create(string firstName, string lastName, string identityNumber, string email,
        string phoneNumber, Guid appUserId, DateTime now)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(identityNumber);
        EnsureContactInfo(firstName, lastName, email, phoneNumber);

        var customer = new Customer
        {
            FirstName = firstName,
            LastName = lastName,
            IdentityNumber = identityNumber,
            Email = email,
            PhoneNumber = phoneNumber,
            AppUserId = appUserId
        };
        customer.MarkCreated(now);
        return customer;
    }

    public void Update(string firstName, string lastName, string email, string phoneNumber, DateTime now)
    {
        EnsureContactInfo(firstName, lastName, email, phoneNumber);

        FirstName = firstName;
        LastName = lastName;
        Email = email;
        PhoneNumber = phoneNumber;
        MarkUpdated(now);
    }

    private static void EnsureContactInfo(string firstName, string lastName, string email, string phoneNumber)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(firstName);
        ArgumentException.ThrowIfNullOrWhiteSpace(lastName);
        ArgumentException.ThrowIfNullOrWhiteSpace(email);
        ArgumentException.ThrowIfNullOrWhiteSpace(phoneNumber);
    }
}
