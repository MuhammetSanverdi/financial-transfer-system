using FinancialTransfer.Application.Features.Queries.ExportAccountTransactions;
using FluentValidation;

namespace FinancialTransfer.Application.Validations;

public sealed class ExportAccountTransactionsQueryRequestValidator : AbstractValidator<ExportAccountTransactionsQueryRequest>
{
    public ExportAccountTransactionsQueryRequestValidator()
    {
        RuleFor(x => x.Filter).NotNull().SetValidator(new TransactionHistoryFilterValidator());
    }
}
