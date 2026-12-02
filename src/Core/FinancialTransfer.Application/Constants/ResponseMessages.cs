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
    public const string CustomerAlreadyExists = "A customer with this identity number or email already exists.";
    public const string ConflictingChange = "The request conflicts with existing data.";
    public const string CustomerNotFound = "Customer not found.";
    public const string AccountNotFound = "Account not found.";
    public const string AccountNumberUnavailable = "Could not allocate an account number. Please retry.";
    public const string RecipientAccountNotFound = "Recipient account not found.";
    public const string IdempotencyKeyReused = "This Idempotency-Key was already used with a different request.";
    public const string InsufficientFunds = "Insufficient funds.";
    public const string AccountPassive = "The account is passive.";
    public const string CurrencyMismatch = "The source and target account currencies differ.";
    public const string TransactionNotFound = "Transaction not found.";
    public const string BatchNotFound = "Batch transfer not found.";
    public const string BatchFailed = "The batch transfer failed; no money was moved.";
}
