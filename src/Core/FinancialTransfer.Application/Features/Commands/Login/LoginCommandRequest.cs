using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.Login;

// Own transaction: a failed attempt must persist the access-failed count, which a rollback would undo.
public sealed record LoginCommandRequest(string Email, string Password)
    : ICommand<IDataResult<LoginCommandResponse>>, IHandlesOwnTransaction;
