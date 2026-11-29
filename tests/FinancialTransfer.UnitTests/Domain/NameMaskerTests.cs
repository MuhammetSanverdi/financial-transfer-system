using FinancialTransfer.Domain.Services;

namespace FinancialTransfer.UnitTests.Domain;

public sealed class NameMaskerTests
{
    [Fact]
    public void NameMasker_Mask_MasksEachPart()
    {
        NameMasker.Mask("Ahmet", "Yılmaz").ShouldBe("Ah*** Yı***");
    }

    [Fact]
    public void NameMasker_Mask_ShortPartKeepsFirstChar()
    {
        NameMasker.Mask("Al", "Li").ShouldBe("A*** L***");
        NameMasker.Mask("A", "Yılmaz").ShouldBe("A*** Yı***");
    }

    [Fact]
    public void NameMasker_Mask_EmptyPart_ReturnsOnlyMask()
    {
        NameMasker.Mask("", "Yılmaz").ShouldBe("*** Yı***");
    }
}
