namespace FinancialTransfer.Application.Constants;

public static class ValidationMessages
{
    public const string EmailRequired = "Email is required.";
    public const string EmailInvalid = "Email is not a valid email address.";
    public const string PasswordRequired = "Password is required.";
    public const string CurrentPasswordRequired = "Current password is required.";
    public const string CurrentPasswordInvalid = "Current password is incorrect.";
    public const string NewPasswordRequired = "New password is required.";
    public const string PasswordTooShort = "Password must be at least 8 characters.";
    public const string PasswordUppercase = "Password must contain an uppercase letter.";
    public const string PasswordLowercase = "Password must contain a lowercase letter.";
    public const string PasswordDigit = "Password must contain a digit.";
    public const string PasswordSymbol = "Password must contain a non-alphanumeric character.";
    public const string NewPasswordSameAsCurrent = "New password must differ from the current password.";
    public const string FirstNameLength = "First name must be between 2 and 100 characters.";
    public const string LastNameLength = "Last name must be between 2 and 100 characters.";
    public const string IdentityNumberInvalid = "Identity number must be exactly 11 digits.";
    public const string EmailTooLong = "Email must be at most 256 characters.";
    public const string PhoneNumberInvalid = "Phone number must be in international format, e.g. +905551234567.";
    public const string InitialPasswordRequired = "Initial password is required.";
    public const string PageInvalid = "Page must be between 1 and 1000000.";
    public const string PageSizeInvalid = "Page size must be between 1 and 100.";
    public const string SearchTooLong = "Search must be at most 100 characters.";
    public const string AccountNameLength = "Account name must be between 1 and 100 characters.";
    public const string CurrencyInvalid = "Currency is not supported.";
    public const string AccountStatusInvalid = "Status must be Active or Passive.";
    public const string AccountNumberInvalid = "Account number must be 16 digits with a valid check digit.";
    public const string AmountPositive = "Amount must be greater than zero.";
    public const string AmountTooLarge = "Amount must not exceed {ComparisonValue}.";
    public const string AmountPrecision = "Amount must have at most 2 decimal places.";
    public const string DescriptionTooLong = "Description must be at most 250 characters.";
    public const string IdempotencyKeyInvalid = "Idempotency-Key header is required and must be a UUID.";
    public const string SameAccountTransfer = "Source and target accounts must be different.";
    public const string BatchSizeInvalid = "Items must contain between 1 and {0} entries.";
    public const string BatchItemRequired = "Batch item is required.";
    public const string DuplicateBatchTarget = "Each target account may appear only once in a batch.";
    public const string DateRangeInvalid = "From must be on or before To.";
    public const string AmountRangeInvalid = "MinAmount must be less than or equal to MaxAmount.";
    public const string AmountNegative = "Amount filters must not be negative.";
    public const string FilterValueInvalid = "Filter value is not supported.";
    public const string InvalidCursor = "Cursor is invalid or does not match the requested sort.";
    public const string ReportRangeTooLong = "The date range must not exceed {0} days.";
    public const string ReportPeriodInvalid = "Period must be daily, weekly or monthly.";
}
