using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Features.Commands.Login;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.ChangePassword;

public sealed record ChangePasswordCommandRequest(string CurrentPassword, string NewPassword)
    : ICommand<IDataResult<LoginCommandResponse>>;
