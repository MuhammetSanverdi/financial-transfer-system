using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FinancialTransfer.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ImmutabilityTriggers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                CREATE FUNCTION reject_modification() RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION '% are immutable', TG_TABLE_NAME;
                END;
                $$ LANGUAGE plpgsql;

                -- Only Pending (1) -> Completed (2) / Failed (3), touching only status, failure_reason and completed_at
                CREATE FUNCTION reject_settled_update() RETURNS trigger AS $$
                BEGIN
                    IF OLD.status = 1
                       AND NEW.status IN (2, 3)
                       AND to_jsonb(NEW) - 'status' - 'failure_reason' - 'completed_at'
                         = to_jsonb(OLD) - 'status' - 'failure_reason' - 'completed_at' THEN
                        RETURN NEW;
                    END IF;
                    RAISE EXCEPTION '% are immutable except for the Pending to Completed/Failed transition', TG_TABLE_NAME;
                END;
                $$ LANGUAGE plpgsql;

                CREATE TRIGGER trg_ledger_entries_immutable
                    BEFORE UPDATE OR DELETE ON ledger_entries
                    FOR EACH ROW EXECUTE FUNCTION reject_modification();

                CREATE TRIGGER trg_financial_transactions_no_delete
                    BEFORE DELETE ON financial_transactions
                    FOR EACH ROW EXECUTE FUNCTION reject_modification();

                CREATE TRIGGER trg_financial_transactions_settled_update
                    BEFORE UPDATE ON financial_transactions
                    FOR EACH ROW EXECUTE FUNCTION reject_settled_update();

                CREATE TRIGGER trg_transfer_batches_no_delete
                    BEFORE DELETE ON transfer_batches
                    FOR EACH ROW EXECUTE FUNCTION reject_modification();

                CREATE TRIGGER trg_transfer_batches_settled_update
                    BEFORE UPDATE ON transfer_batches
                    FOR EACH ROW EXECUTE FUNCTION reject_settled_update();
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DROP TRIGGER IF EXISTS trg_transfer_batches_settled_update ON transfer_batches;
                DROP TRIGGER IF EXISTS trg_transfer_batches_no_delete ON transfer_batches;
                DROP TRIGGER IF EXISTS trg_financial_transactions_settled_update ON financial_transactions;
                DROP TRIGGER IF EXISTS trg_financial_transactions_no_delete ON financial_transactions;
                DROP TRIGGER IF EXISTS trg_ledger_entries_immutable ON ledger_entries;
                DROP FUNCTION IF EXISTS reject_settled_update();
                DROP FUNCTION IF EXISTS reject_modification();
                """);
        }
    }
}
