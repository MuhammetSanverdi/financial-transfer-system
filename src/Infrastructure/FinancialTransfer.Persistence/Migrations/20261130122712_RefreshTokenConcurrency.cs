using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FinancialTransfer.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class RefreshTokenConcurrency : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Model-only change: refresh_tokens.revoked_at became a concurrency token, no DDL needed.
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
