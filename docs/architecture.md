# Architecture & Decisions

Short decision log. Each entry: what we chose, why, and what we rejected.

## Solution layout

- `src/Core` (Domain, Application), `src/Infrastructure` (Persistence, Infrastructure), `src/Presentation` (WebAPI), `tests/`.
- Dependency rule: Domain ← Application ← Persistence/Infrastructure ← WebAPI. Inner layers never reference outer ones.
- Central Package Management (`Directory.Packages.props`) keeps one version per package; shared build settings
  (net10.0, nullable, warnings as errors) live in `Directory.Build.props`.
- Rejected: a separate Mapper project. Mapping is an application concern; Mapster lives in `Application/Mapping`.

## Domain

- Rich entities: `Account.Debit/Credit` enforce balance, status and currency rules; `CheckDebit/CheckCredit` return a
  failure reason instead of throwing, so a failed attempt can be recorded as a `Failed` transaction.
- Money is `decimal` (`numeric(19,4)` in PostgreSQL). Floating point types are never used for amounts.
- Ids are `Guid.CreateVersion7()`: time-ordered, so B-tree inserts stay append-like (better than random v4).
- Ledger: every balance change writes an immutable `LedgerEntry` (Debit = money out, Credit = money in, with
  `BalanceAfter`). `accounts.balance` is the fast read value; the ledger is the audit trail and lets us verify
  `balance == Σ credits − Σ debits`. Deposits/withdrawals are single-sided (no system "cash" account) to avoid a
  hot row that every deposit would lock.
- Account numbers: 16 digits with a Luhn check digit, so typos are rejected before hitting the database.
- Transaction numbers: `FT` + business date + 10 Crockford base32 chars (no I/L/O/U), generated with a CSPRNG;
  uniqueness is also enforced by a unique index.
- Domain guards (`ArgumentException.ThrowIfNullOrWhiteSpace`, positive amounts) catch programmer errors; user-facing
  validation (lengths, formats) lives in FluentValidation validators.

## Application

- CQRS with in-house `ICommand/IQuery` + handlers. Rejected MediatR: commercial license since v13 and the extra
  indirection is not needed. Handlers are injected directly into controllers.
- Cross-cutting concerns are Scrutor decorators: Logging → Validation → Transaction → handler.
  Validation returns an error result (no exceptions); Transaction commits on success and rolls back otherwise.
- Money commands implement `IHandlesOwnTransaction`: they must commit a `Failed` record even when the business
  rule fails, which a generic "rollback on error" decorator would undo.
- Result pattern (`IResult`, `IDataResult<T>`, `ErrorType`): expected failures are values, not exceptions;
  `ErrorType` maps to HTTP status codes in the API layer.
- Two pagination styles: offset (`PagedResponse`) for the small, searchable customer list; keyset/cursor
  (`CursorPagedResponse`) for transaction history, where `OFFSET` gets slower page by page and shifts when new
  rows arrive.
- Options (`Transactions`, `Reporting`) are validated at startup (`ValidateOnStart`), so bad configuration fails
  fast instead of on the first request.

## Persistence

- EF Core + Npgsql, snake_case names (`EFCore.NamingConventions`), `AddDbContextPool` to reuse context instances
  under load. All entity mapping lives in `IEntityTypeConfiguration` classes, not attributes, so Domain stays
  persistence-agnostic.
- Money is `numeric(19,4)`; `Currency` is stored as its string code (`varchar(3)`) so rows stay readable in SQL.
- The database enforces the invariants too, not only the code: `balance >= 0` and `amount > 0` check constraints,
  unique account/transaction numbers, and a partial unique index on `(initiated_by_user_id, idempotency_key)`
  for idempotent retries.
- Immutability triggers: `ledger_entries` reject any UPDATE/DELETE; `financial_transactions` and
  `transfer_batches` reject DELETE and allow only the `Pending → Completed/Failed` update. A bug or a manual SQL
  session cannot rewrite history.
- `Account.Version` maps to PostgreSQL's `xmin` as an optimistic concurrency token: a safety net behind the
  `SELECT … FOR UPDATE` lock used by money commands.
- Foreign keys are `Restrict`: financial history is never deleted by cascade.
- Indexes follow the queries: `(account, created_at, id)` for keyset history, `(status|type, created_at)` for
  admin lists and stats, `(customer_id)` and `(last_name, first_name)` for lookups.
- Integration tests run against a real PostgreSQL (Testcontainers), not the in-memory provider, because
  triggers, constraints, locking and `xmin` only exist in the real database. Rejected: Respawn — tables are
  reset with `TRUNCATE` (row triggers block `DELETE`).
