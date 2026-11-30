using FinancialTransfer.Application.Abstractions;
using FinancialTransfer.Application.Abstractions.Messaging;
using FinancialTransfer.Application.Constants;
using FinancialTransfer.Application.Repositories;
using FinancialTransfer.Application.Results;
using FinancialTransfer.Application.Services;
using FinancialTransfer.Domain.Enums;

namespace FinancialTransfer.Application.Features.Queries.GetAccountStatement;

public sealed class GetAccountStatementQueryHandler(IReportRepository reports, IAccountRepository accounts, AccountAccessGuard guard,
    IBusinessCalendar calendar) : IQueryHandler<GetAccountStatementQueryRequest, IDataResult<AccountStatementResponse>>
{
    public async Task<IDataResult<AccountStatementResponse>> HandleAsync(GetAccountStatementQueryRequest query, CancellationToken cancellationToken)
    {
        var account = await guard.CanAccessAsync(query.AccountId, cancellationToken)
            ? await accounts.GetResponseAsync(query.AccountId, cancellationToken)
            : null;
        if (account is null)
        {
            return new ErrorDataResult<AccountStatementResponse>(ErrorType.NotFound, ResponseMessages.AccountNotFound);
        }

        // To is inclusive, so the range ends at the start of the next business day.
        var data = await reports.GetStatementAsync(query.AccountId, calendar.StartOfDayUtc(query.From),
            calendar.StartOfDayUtc(query.To.AddDays(1)), cancellationToken);

        var totalIn = data.Lines.Where(l => l.Direction == EntryDirection.Credit).Sum(l => l.Amount);
        var totalOut = data.Lines.Where(l => l.Direction == EntryDirection.Debit).Sum(l => l.Amount);
        var closing = data.Lines.Count > 0 ? data.Lines[^1].BalanceAfter : data.OpeningBalance;

        return new SuccessDataResult<AccountStatementResponse>(new AccountStatementResponse(account.Id, account.AccountNumber, account.Currency,
            query.From, query.To, data.OpeningBalance, closing, totalIn, totalOut, data.Lines));
    }
}
