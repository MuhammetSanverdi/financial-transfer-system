namespace FinancialTransfer.UnitTests;

public sealed class SmokeTests
{
    [Fact]
    public void Solution_Builds_ReferencesResolve()
    {
        typeof(FinancialTransfer.Domain.Common.DataStatus).Assembly.GetName().Name
            .ShouldBe("FinancialTransfer.Domain");
    }
}
