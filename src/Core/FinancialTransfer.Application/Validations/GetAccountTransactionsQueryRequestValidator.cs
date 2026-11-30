using FinancialTransfer.Application.Features.Queries.GetAccountTransactions;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class GetAccountTransactionsQueryRequestValidator : AbstractValidator<GetAccountTransactionsQueryRequest>
{
    public GetAccountTransactionsQueryRequestValidator()
    {
        RuleFor(x => x.Filter).NotNull().SetValidator(new TransactionHistoryFilterValidator());
    }
}
