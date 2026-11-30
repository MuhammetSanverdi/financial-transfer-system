using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services.Auth;

namespace FinancialTransfer.Application.Features.Commands.Login;

public sealed class LoginCommandHandler(IIdentityService identityService, AuthTokenIssuer tokenIssuer)
    : ICommandHandler<LoginCommandRequest, IDataResult<LoginCommandResponse>>
{
    public async Task<IDataResult<LoginCommandResponse>> HandleAsync(LoginCommandRequest command, CancellationToken cancellationToken)
    {
        var user = await identityService.ValidateCredentialsAsync(command.Email, command.Password, cancellationToken);
        var found = user is null ? null : await identityService.FindWithRoleAsync(user.Id, cancellationToken);

        // Same message for unknown email and wrong password, so accounts cannot be enumerated.
        if (found is not { } userWithRole)
        {
            return new ErrorDataResult<LoginCommandResponse>(ErrorType.Unauthorized, ResponseMessages.InvalidCredentials);
        }

        var response = await tokenIssuer.IssueAsync(userWithRole.User, userWithRole.Role, null, cancellationToken);
        return new SuccessDataResult<LoginCommandResponse>(response);
    }
}
