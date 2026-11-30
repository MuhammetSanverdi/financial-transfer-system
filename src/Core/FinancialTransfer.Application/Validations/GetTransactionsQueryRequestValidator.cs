using FinancialTransfer.Application.Features.Queries.GetTransactions;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class GetTransactionsQueryRequestValidator : AbstractValidator<GetTransactionsQueryRequest>
{
    public GetTransactionsQueryRequestValidator()
    {
        RuleFor(x => x.Filter).NotNull().SetValidator(new TransactionHistoryFilterValidator());
    }
}
