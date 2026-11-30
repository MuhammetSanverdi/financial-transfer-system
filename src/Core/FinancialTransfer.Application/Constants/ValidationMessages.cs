namespace FinancialTransfer.Application.Constants;

public static class ValidationMessages
{
    public const string EmailRequired = "Email is required.";
    public const string EmailInvalid = "Email is not a valid email address.";
    public const string PasswordRequired = "Password is required.";
    public const string CurrentPasswordRequired = "Current password is required.";
    public const string CurrentPasswordInvalid = "Current password is incorrect.";
    public const string NewPasswordRequired = "New password is required.";
    public const string NewPasswordTooShort = "New password must be at least 8 characters.";
    public const string NewPasswordUppercase = "New password must contain an uppercase letter.";
    public const string NewPasswordLowercase = "New password must contain a lowercase letter.";
    public const string NewPasswordDigit = "New password must contain a digit.";
    public const string NewPasswordSymbol = "New password must contain a non-alphanumeric character.";
    public const string NewPasswordSameAsCurrent = "New password must differ from the current password.";
}
