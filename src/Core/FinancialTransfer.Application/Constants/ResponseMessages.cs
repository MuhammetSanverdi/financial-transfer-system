namespace FinancialTransfer.Application.Constants;

public static class ResponseMessages
{
    public const string ValidationFailed = "One or more validation errors occurred.";
    public const string InvalidRequest = "The request is invalid.";
    public const string UnexpectedError = "An unexpected error occurred.";

    public const string InvalidCredentials = "Invalid email or password.";
    public const string InvalidRefreshToken = "The refresh token is invalid or expired.";
    public const string UserNotFound = "User not found.";
    public const string EmailAlreadyExists = "A user with this email already exists.";
    public const string PasswordChangeRequired = "You must change your password before using this endpoint.";
}
