namespace FinancialTransfer.Domain.Services;

public static class NameMasker
{
    public static string Mask(string firstName, string lastName) =>
        $"{MaskPart(firstName)} {MaskPart(lastName)}";

    private static string MaskPart(string part)
    {
        if (string.IsNullOrEmpty(part)) return "***";
        var visible = part.Length <= 2 ? 1 : 2;
        return part[..visible] + "***";
    }
}
