using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Features.Commands.Login;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.RefreshToken;

// Own transaction: revoking the token family on reuse must be committed even though the result is a failure.
public sealed record RefreshTokenCommandRequest(string? RefreshToken)
    : ICommand<IDataResult<LoginCommandResponse>>, IHandlesOwnTransaction;
