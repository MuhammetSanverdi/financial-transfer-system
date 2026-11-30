using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Results;

namespace FinancialTransfer.Application.Features.Commands.Logout;

public sealed record LogoutCommandRequest(string? RefreshToken) : ICommand<IResult>;
