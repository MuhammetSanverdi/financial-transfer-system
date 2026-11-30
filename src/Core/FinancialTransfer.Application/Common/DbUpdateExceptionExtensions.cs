using System.Data.Common;
using Microsoft.EntityFrameworkCore;

namespace FinancialTransfer.Application.Common;

public static class DbUpdateExceptionExtensions
{
    private const string UniqueViolation = "23505";

    // Provider-neutral: Npgsql exposes SqlState on DbException and the constraint name in Exception.Data,
    // so Application needs no Npgsql reference.
    public static bool IsUniqueViolation(this DbUpdateException exception, string? constraintName = null) =>
        exception.InnerException is DbException { SqlState: UniqueViolation } inner
        && (constraintName is null || inner.Data["ConstraintName"] as string == constraintName);
}
