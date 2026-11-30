namespace FinancialTransfer.Application.Common;

public sealed record CursorPagedResponse<T>(IReadOnlyList<T> Items, string? NextCursor, bool HasMore);
