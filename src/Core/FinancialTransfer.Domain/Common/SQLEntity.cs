namespace FinancialTransfer.Domain.Common;

public abstract class SQLEntity
{
    public Guid Id { get; protected set; } = Guid.CreateVersion7();
    public DateTime CreatedAt { get; protected set; }
    public DateTime? UpdatedAt { get; protected set; }
    public DateTime? DeletedAt { get; protected set; }
    public DataStatus DataStatus { get; protected set; } = DataStatus.Created;

    protected void MarkCreated(DateTime now)
    {
        CreatedAt = now;
        DataStatus = DataStatus.Created;
    }

    protected void MarkUpdated(DateTime now)
    {
        UpdatedAt = now;
        DataStatus = DataStatus.Updated;
    }
}
