# Architecture & Decisions

How the backend is built and why. Each section states what we chose, why, and what we rejected. The API is described
in [api.md](api.md); the load test in [tests/Load/README.md](../tests/Load/README.md).

## At a glance

A one-page summary; the sections below give the details and the rejected alternatives.

**Architecture.** Clean Architecture in five projects: Domain ← Application ← Persistence / Infrastructure ← WebAPI.
Application uses CQRS with its own `ICommand`/`IQuery` handlers (no MediatR). Logging, validation and transactions are
decorators around the handlers. Expected failures are result values (`IDataResult<T>` + `ErrorType`), not exceptions.
Entities guard their own rules (`Account.Debit/Credit`).

**Technical choices.**

| Area | Choice | Why |
|---|---|---|
| Stack | .NET 10, ASP.NET Core, EF Core, PostgreSQL | Strong transactions, row locks, constraints and triggers in one database |
| Money movement | One DB transaction, `SELECT … ORDER BY id FOR NO KEY UPDATE`, checks after the lock | No overdraft or lost update under concurrency; fixed lock order prevents deadlocks; `NO KEY UPDATE` does not block FK inserts |
| History | Immutable ledger (`balance_after` per entry); triggers reject UPDATE/DELETE | Every balance is explainable and cannot be rewritten |
| Failures | Business rejections (insufficient funds, passive account, currency mismatch) are stored as `Failed`; invalid input is only a 400 | Audit trail, support and reports; malformed requests do not fill the table |
| Retries | Required `Idempotency-Key`, unique index + request hash | A repeated request replays the first outcome; a different body with the same key is 409 |
| Reads | Keyset paging for history, streamed CSV, per-day summary rows for reports | Stable, fast pages and reports that do not scan the ledger |
| Auth | Identity, 15-min JWT in memory, rotating refresh token in an HttpOnly SameSite=Strict cookie | XSS cannot read the refresh token; reuse of a rotated token revokes the session |
| Abuse limits | Rate limits: auth per IP, lookup and money per user | Brute force, account enumeration and request floods |
| Web | React 19 SPA, TanStack Query, served by nginx on the same origin | No CORS; the cookie stays first-party |
| Delivery | Docker Compose (PostgreSQL, API, nginx + web), migrations and demo seed on startup | One command to run |
| Tests | xUnit unit tests, integration tests on real PostgreSQL (Testcontainers), Playwright e2e, k6 load test | Concurrency and SQL behavior are tested on the real database |

**Trade-offs.** Synchronous locking serializes requests on the same hot account; that is acceptable here and measured
in the load test. The next steps (more instances with a shared rate-limit store, read replicas, async settlement with an
outbox, partitioning) are under [Scaling path](#scaling-path).

## Layers and dependency rule

```mermaid
flowchart LR
    WebAPI["WebAPI<br/>controllers, filters, exception handler"] --> Application
    WebAPI --> Persistence
    WebAPI --> Infrastructure
    Persistence["Persistence<br/>EF Core, repositories, migrations, seeding"] --> Application
    Infrastructure["Infrastructure<br/>JWT, Identity, current user, calendar"] --> Application
    Application["Application<br/>CQRS handlers, validators, decorators, ports"] --> Domain["Domain<br/>entities, enums, domain services"]
```

- `src/Core` (Domain, Application), `src/Infrastructure` (Persistence, Infrastructure), `src/Presentation` (WebAPI), `tests/`.
- Dependency rule: Domain ← Application ← Persistence/Infrastructure ← WebAPI. Inner layers never reference outer ones.
- Central Package Management (`Directory.Packages.props`) keeps one version per package; shared build settings
  (net10.0, nullable, warnings as errors) live in `Directory.Build.props`.
- Rejected: a separate Mapper project. Mapping is an application concern; Mapster lives in `Application/Mapping`.

## Conventions

- Project and namespace layout `FinancialTransfer.{Project}.{Folder}`; each outer project exposes one `ServiceRegistration`
  (`AddApplication`, `AddPersistence`, `AddInfrastructureServices`) so `Program.cs` stays a list of calls.
- Feature folders: `Features/Commands/{Name}/{Name}CommandRequest|CommandHandler|CommandResponse.cs`, the same with
  `Query` for reads; validators in `Validations/{RequestType}Validator.cs`. One use case = one folder.
- `sealed` classes, primary constructors, `sealed record` for requests and responses, file-scoped namespaces.
- Every async method ends in `Async` and passes its `CancellationToken` down to EF and Npgsql.
- User-facing messages are constants in `Application/Constants/ResponseMessages.cs` and `ValidationMessages.cs`.
- Ids `Guid.CreateVersion7()`, money `decimal`, time `DateTime` UTC from `TimeProvider`.
- Tests: `Scenario_Condition_ExpectedResult`; unit tests (xUnit v3, Shouldly, NSubstitute) and integration tests against a
  real PostgreSQL in Testcontainers.
- Deliberately not used: MediatR, AutoMapper, FluentAssertions, Newtonsoft.Json, Swashbuckle, Respawn (each has a built-in or
  simpler replacement; MediatR and AutoMapper are also commercial now).

## Application: CQRS without MediatR

- CQRS with in-house `ICommand/IQuery` + handlers. Rejected MediatR: commercial license since v13 and the extra
  indirection is not needed. Handlers are injected directly into controllers.
- Cross-cutting concerns are Scrutor decorators: Logging → Validation → Transaction → handler.
  Validation returns an error result (no exceptions); Transaction commits on success and rolls back otherwise.
- Money commands implement `IHandlesOwnTransaction`: they must commit a `Failed` record even when the business
  rule fails, which a generic "rollback on error" decorator would undo.
- Result pattern (`IResult`, `IDataResult<T>`, `ErrorType`): expected failures are values, not exceptions;
  `ErrorType` maps to HTTP status codes in the API layer.
- `ResultFactory.Failure<TResponse>` exists only for decorators, which know just `TResponse`: it returns an
  `ErrorResult` or, via `Activator.CreateInstance`, an `ErrorDataResult<T>`. It runs only on failures, so there is
  no caching. Handlers build their error results directly.
- Two pagination styles: offset (`PagedResponse`) for the small, searchable customer list; keyset/cursor
  (`CursorPagedResponse`) for transaction history, where `OFFSET` gets slower page by page and shifts when new
  rows arrive.
- Options (`Transactions`, `Reporting`) are validated at startup (`ValidateOnStart`), so bad configuration fails
  fast instead of on the first request.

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

## Data model

Generated from the EF Core configurations (snake_case tables; Identity tables other than users are omitted).
Enums are stored as integers except `currency` (`varchar(3)`).

```mermaid
erDiagram
    asp_net_users ||--o| customers : "app_user_id (unique)"
    asp_net_users ||--o{ refresh_tokens : user_id
    customers ||--o{ accounts : customer_id
    accounts ||--o{ financial_transactions : "source_account_id (null for deposits)"
    accounts ||--o{ financial_transactions : "target_account_id (null for withdrawals)"
    accounts ||--o{ ledger_entries : account_id
    accounts ||--o{ account_daily_summaries : account_id
    accounts ||--o{ transfer_batches : source_account_id
    transfer_batches |o--o{ financial_transactions : batch_id
    financial_transactions ||--o{ ledger_entries : transaction_id

    asp_net_users {
        uuid id PK
        varchar email
        text password_hash
        boolean must_change_password
        uuid customer_id "lookup column, no FK"
        int access_failed_count
        timestamptz lockout_end
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK "SHA-256"
        varchar replaced_by_token_hash
        timestamptz expires_at
        timestamptz revoked_at
    }
    customers {
        uuid id PK
        uuid app_user_id FK
        varchar first_name
        varchar last_name
        varchar identity_number UK
        varchar email UK
        varchar phone_number
        int data_status
    }
    accounts {
        uuid id PK
        uuid customer_id FK
        char account_number UK "16 digits, Luhn"
        varchar name
        varchar currency
        numeric balance "numeric(19,4), CHECK >= 0"
        int status "Active / Passive"
        xid xmin "optimistic concurrency token"
    }
    financial_transactions {
        uuid id PK
        varchar transaction_number UK
        int type "Deposit / Withdrawal / Transfer"
        int status "Pending / Completed / Failed"
        uuid source_account_id FK
        uuid target_account_id FK
        uuid batch_id FK
        numeric amount "CHECK > 0"
        varchar currency
        int failure_reason
        uuid initiated_by_user_id
        varchar idempotency_key "unique per user when not null"
        varchar request_hash "SHA-256"
        timestamptz created_at
        timestamptz completed_at
    }
    ledger_entries {
        uuid id PK
        bigint sequence "identity, insert order"
        uuid account_id FK
        uuid transaction_id FK
        int direction "Debit / Credit"
        numeric amount "CHECK > 0"
        numeric balance_after
        timestamptz created_at
    }
    transfer_batches {
        uuid id PK
        uuid source_account_id FK
        numeric total_amount
        int item_count
        int status
        varchar failure_reason
        uuid initiated_by_user_id
        varchar idempotency_key "unique per user"
        varchar request_hash
    }
    account_daily_summaries {
        uuid account_id PK
        date date PK "business date"
        int type PK
        varchar currency
        int completed_count
        numeric completed_in_amount
        numeric completed_out_amount
        int failed_count
        numeric failed_amount
    }
```

- `accounts.balance` is the current value; `ledger_entries` is the append-only audit trail. Invariant:
  `balance = Σ credits − Σ debits` per account (checked by the integration tests and the load test).
- A transfer is one `financial_transactions` row and two ledger entries; a deposit or withdrawal has one.
  A `Failed` transaction has no ledger entries.
- `account_daily_summaries` is a write-time aggregate for reports (see Reports).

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
  `SELECT … FOR NO KEY UPDATE` lock used by money commands.
- Foreign keys are `Restrict`: financial history is never deleted by cascade.
- Indexes follow the queries: `(account, created_at, id)` for keyset history, `(status|type, created_at)` for
  admin lists and stats, `(customer_id)` and `(last_name, first_name)` for lookups.
- Integration tests run against a real PostgreSQL (Testcontainers), not the in-memory provider, because
  triggers, constraints, locking and `xmin` only exist in the real database. Rejected: Respawn — tables are
  reset with `TRUNCATE` (row triggers block `DELETE`).

## Indexing

Every index exists for a specific query; none is "just in case".

| Index | Serves |
|---|---|
| `accounts (account_number)` unique | Transfer target and lookup by number; uniqueness of generated numbers |
| `accounts (customer_id)` | `GET /api/accounts/me`, a customer's accounts, report scoping |
| `customers (email)`, `(identity_number)`, `(app_user_id)` unique | Duplicate checks, login → customer |
| `customers (last_name, first_name)` | Admin customer list sorting and prefix search |
| `financial_transactions (source_account_id, created_at, id)` and `(target_account_id, created_at, id)` | Account history keyset paging, sorted by time: one per `UNION ALL` branch |
| `financial_transactions (source_account_id, amount, id)` and `(target_account_id, amount, id)` | The same, sorted by amount |
| `financial_transactions (created_at, id)` | Admin `GET /api/transactions` keyset paging |
| `financial_transactions (status, created_at)`, `(type, created_at)` | Admin filters by status or type over a date range |
| `financial_transactions (transaction_number)` unique | `GET /api/transactions/{transactionNumber}` |
| `financial_transactions (initiated_by_user_id, idempotency_key)` unique, partial (`key IS NOT NULL`) | Idempotency lookup and the race guard; batch items (no key) are excluded |
| `financial_transactions (batch_id)` | Loading a batch's items for a replay |
| `transfer_batches (initiated_by_user_id, idempotency_key)` unique | Batch idempotency |
| `ledger_entries (account_id, sequence)` | Statement lines in real balance order; opening balance = last entry before the range |
| `ledger_entries (account_id, created_at, id)` | Date bounds of the statement range |
| `ledger_entries (transaction_id)` | Ledger entries of a transaction (detail endpoint) |
| `account_daily_summaries (account_id, date, type)` primary key | Upsert target (`ON CONFLICT`) and per-account report ranges |
| `refresh_tokens (token_hash)` unique | Refresh and logout lookups |

The trade-off: `financial_transactions` has ten secondary indexes, so each insert updates eleven B-trees (with the primary key). Writes are one row per
movement, reads (history pages) are far more frequent, and v7 ids keep inserts append-like.

## Concurrency strategy

Three approaches were considered for money movement:

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Synchronous, one DB transaction, pessimistic row locks taken in a fixed order | Always consistent, simple, provable with tests; requests on the same hot account run one after another |
| B | Optimistic concurrency only (row version + retry) | Fast with little contention; under contention most attempts fail and retry (retry storms on hot balances) |
| C | Asynchronous: API stores `Pending` + outbox/queue, a worker settles it, the client polls | Higher ceiling and real "pending" semantics; needs a worker, outbox, polling and eventual consistency |

What A looks like in practice, layer by layer:

1. **Row locks, ordered by id.** `SELECT … WHERE id IN (…) ORDER BY id FOR NO KEY UPDATE` locks every account a movement
   touches (a batch locks its source and all targets in one statement). Two transfers A→B and B→A both lock the lower id
   first, so they queue instead of deadlocking. `NO KEY UPDATE` instead of `FOR UPDATE`, see Accounts.
2. **Checks on the locked rows.** Balance, status and currency are checked after the lock, so no other movement can
   change them between check and write. Locks are held only for this short, I/O-free section.
3. **`xmin` optimistic token** for the updates that do not lock (customer and account edits): a concurrent change makes
   `SaveChanges` fail with 409 instead of silently overwriting.
4. **Idempotency** through a unique index on `(user, idempotency_key)`, not an in-memory check, so it also holds across
   parallel requests and several API instances.
5. **Database guards:** `balance >= 0` and `amount > 0` check constraints, and immutability triggers on
   `ledger_entries`, `financial_transactions` and `transfer_batches`. Even a bug or a manual SQL session cannot overdraw
   an account or rewrite history.

Rejected as well: `SERIALIZABLE` isolation (the same contention shows up as serialization failures that must be retried);
application-level locks (`SemaphoreSlim`, Redis locks), which do not cover a second instance or a manual SQL session.

### Money movement

- Deposit, withdrawal and transfer share one `MoneyMovementProcessor`; handlers only authorize (deposit/withdrawal:
  admin any account, customer own; transfer: customers only, own source, target by account number) and then call it.
  The processor takes the user id as input instead of reading the HTTP user, so a seeder can reuse it.
- The commands handle their own transaction (`IHandlesOwnTransaction`): a business failure (insufficient funds,
  passive account, currency mismatch) is committed as a `Failed` transaction and counted in the daily summary,
  then returned as 422 with the transaction in `data`.
- Flow: idempotency lookup → begin transaction → insert `Pending` → `SELECT … FOR NO KEY UPDATE` on the accounts (id
  order) → domain checks on the locked rows → balances, ledger entries with `BalanceAfter`, summary upserts →
  `Completed`/`Failed` → commit. Locks are held only for this short, I/O-free section.
- Idempotency: every request needs an `Idempotency-Key` header (UUID). `(user, key)` is unique; the request is
  fingerprinted with a SHA-256 `RequestHash` (type, accounts, amount as `F2`, description; invariant culture).
  Same key + same hash replays the stored outcome with its original status and `Idempotency-Replayed: true`;
  same key + different payload → 409. Keys are per user, so two users can use the same key. The key is stored in
  canonical form (`Guid.ToString("D")`, lowercase), so different spellings of the same UUID are one key.
- Two identical requests can both miss the lookup. The second insert then waits on the unique index and gets
  `23505` on `ux_financial_transactions_user_idempotency_key` once the first commits; the processor rolls back and
  replays the committed outcome instead of returning an error. One helper, `DbUpdateException.IsUniqueViolation`,
  reads `SqlState` and the constraint name from the exception's `Data`, so the Application layer needs no Npgsql
  reference; `GlobalExceptionHandler` uses the same helper to map any other unique violation to 409.
- The transaction's currency is read (untracked) before the insert, because the row is immutable after insert
  except for the status fields; account currency never changes, so this read cannot go stale.
- Daily summaries are written with one `INSERT … ON CONFLICT (account_id, date, type) DO UPDATE SET x = x + EXCLUDED.x`
  (no read-modify-write). Amounts go In on the credited account and Out on the debited one; only the initiating
  account counts the transaction, so a transfer is not counted twice.
- Validation: amount > 0, ≤ `Transactions:MaxAmount`, at most 2 decimals (`amount == Math.Round(amount, 2)`),
  description ≤ 250, key is a UUID. Same-account transfers are rejected with 400 before anything is written.
- Rate limit `money`: fixed window per user (`RateLimiting:Money:PermitLimit` per `RateLimiting:Money:WindowSeconds`,
  defaults 30 per 10 s), 429 as ProblemDetails. Its own keys, so it is tuned independently of the `auth` limit.
- Rejected: optimistic concurrency only (retries under contention on hot accounts); a serializable isolation level
  (retry storms); a separate idempotency table (the unique index on the transaction row is enough).

### Batch transfer

- `POST /api/transactions/transfers/batch` (customers only, `money` rate limit): one own source account pays up to
  `Transactions:MaxBatchSize` (default 100) distinct target account numbers, all or nothing. The validator checks the
  size, duplicate targets and each item's amount (same rules as a single transfer); the handler resolves the numbers to
  ids (untracked, unknown → 404) and rejects the source as a target with 400.
- `MoneyMovementProcessor.ExecuteBatchAsync`: idempotency lookup on `transfer_batches` → begin transaction → insert the
  `Pending` batch → one `LockAccountsAsync` call with the source and all targets (one id-ordered lock set, so two
  batches cannot deadlock) → checks on the locked rows → writes → commit.
- Checks: the source is debited for the **total**, so items that each fit the balance but together do not are rejected;
  each target must accept a credit in the source currency. All checks run before the first write, so a failure has no
  item work to undo: the same transaction marks the batch `Failed` (`"{AccountNumber}: {reason}"`, or
  `InsufficientFunds` for the source total) and commits it, and the API returns 422 with the batch in `data`.
  No item transactions and no daily summary rows are written for a failed batch.
- Success: per item a `Completed` transfer `FinancialTransaction` with `BatchId` and no idempotency key (the key
  belongs to the batch), plus a debit and a credit ledger entry (added with `AddRange`). One summary upsert for the
  source (total out, count = item count) and one per target (amount in). 201 with the batch and its transactions.
- Idempotency: `(user, key)` is unique on `transfer_batches` (`ux_transfer_batches_user_idempotency_key`); a lost
  insert race (`23505`) replays the committed batch, as for single movements. `RequestHasher.HashBatch` fingerprints
  the source, the items **in request order** and the description, so a reordered batch with the same key is a 409. A
  replay returns the stored batch with its transactions in the original item order.
- Idempotency keys are scoped per endpoint type: single movements and batches have separate key spaces
  (`financial_transactions` vs `transfer_batches`), so the same key on both executes both.
- Batch items have no key of their own; they store the batch's request hash only as a fingerprint (the column is
  required). The failure log line masks the account number to its last 4 digits; the stored reason keeps it.
- Rejected: a separate transaction per item (partial batches); a second database transaction to record the failure
  (unneeded, since nothing is written before the checks pass); locking accounts one by one (deadlock risk).

### Concurrency proof

- `ConcurrencyTests` fire parallel requests through a shared `HttpClient` per user (`Task.WhenAll`) against the real PostgreSQL;
  the test connection string allows `Maximum Pool Size=100`.
- 50 parallel withdrawals of 100 on a 1000 balance: exactly 10 succeed, 40 fail with `InsufficientFunds`, no 5xx,
  final balance 0 (no overdraw, no lost update).
- 200 random transfers in both directions between 4 accounts: no 5xx (no deadlock), total money conserved, no
  negative balance, `Completed + Failed == 200`.
- 20 parallel deposits with one idempotency key: one transaction, one ledger entry, every response is that outcome.
- Deposits racing a deactivation: every 201 has its ledger entry, every 422 is `AccountPassive`, the account ends
  `Passive`.
- Every test checks `balance == SUM(credit) - SUM(debit)` of the account's ledger entries.

### Load test findings

- 200 virtual users doing random transfers between five demo accounts: 0 errors, no deadlocks, money conserved, every
  balance equal to its ledger. p95 latency is 1.42 s at 200 VUs and 161 ms at 20 VUs: the extra time is queueing for
  the row locks of five hot accounts, which is the cost of Approach A on a worst-case workload.
- Npgsql's default pool (100) equals PostgreSQL's default `max_connections` (100). Under load the API held all of them,
  and one extra client (`psql`) made 75 % of the requests fail with `53300 too many clients` (500). The compose
  connection string now sets `Maximum Pool Size=50`: room for other clients. The next run measured 278 RPS (was 178) and
  p95 1.42 s (was 3.6 s), consistent with fewer connections contending for the same rows.

## Accounts

- Ownership is checked in one place (`AccountAccessGuard`): admins see every account, customers only their own.
  A foreign account returns 404, not 403, so account ids cannot be probed.
- `LockAccountsAsync` runs `SELECT … ORDER BY id FOR NO KEY UPDATE` inside the caller's transaction (pessimistic
  lock for money movement; ordering by id prevents deadlocks). It selects `xmin` explicitly because `*` skips system
  columns. `NO KEY UPDATE`, not `FOR UPDATE`: inserting a row with a foreign key to the account (the `Pending`
  transaction) takes `FOR KEY SHARE` on it, and upgrading that to `FOR UPDATE` deadlocked under parallel load
  (found by the concurrency tests). `NO KEY UPDATE` is what a plain balance `UPDATE` takes anyway; it still
  excludes other movers and status changes.
- The status change takes the same row lock, so it queues behind in-flight money movements and every later one
  sees the new status. It used to rely on `xmin` alone, but on an account with steady traffic the deactivation then
  always lost with 409 (found by the concurrency tests): an admin could not freeze a busy account.
- Updates that don't lock are protected by the `xmin` row version: a concurrent change makes `SaveChanges` throw
  `DbUpdateConcurrencyException`, mapped to 409.
- Account numbers: generate, check unused, up to 3 tries; the unique index is the final guard. Catching a unique
  violation and retrying inside the same transaction is impossible in PostgreSQL (the transaction is aborted).
- Account lookup (for choosing a transfer target) returns only the masked holder name, currency and active flag,
  and is rate limited per user (30/min, `RateLimiting:Lookup:PermitLimit`) against enumeration.

## Customers

- Admin-only feature. Creating a customer also creates its Identity login (`MustChangePassword = true`) inside the
  same DB transaction (`TransactionDecorator`), because Identity uses the same `DbContext`: if the Identity user
  cannot be created, no customer row remains. An email change updates the login email in the same transaction.
- Uniqueness is checked in the handler for a friendly 409, but the unique indexes are the real guarantee: a
  concurrent duplicate that slips past the check hits PostgreSQL `23505`, which `GlobalExceptionHandler` maps to 409.
- Search is an `ILIKE` prefix match (user input escaped) projected straight to the list DTO in SQL; the customer
  list uses offset paging (small, admin-only, needs page numbers).
- The forced-password-change filter skips `[AllowAnonymous]` endpoints: `[AllowAnonymous]` skips authorization,
  not authentication, so a stale token would otherwise block login.

## History

- Routes: `GET /api/accounts/{id}/transactions` (admin any, customer own; foreign account → 404 via `AccountAccessGuard`),
  `GET /api/accounts/{id}/transactions/export` (CSV), `GET /api/transactions` (admin, optional `customerId`),
  `GET /api/transactions/{transactionNumber}` (customer only if the source or target account is its own, else 404).
- The detail returns only the caller's own ledger entries (admin: all), so a transfer never reveals the counterparty's
  `balanceAfter`.
  The read routes opt out of the `money` rate limit.
- Filters: business-date `from`/`to`, `type`, `status`, `minAmount`/`maxAmount`, `sortBy` (`CreatedAt`/`Amount`),
  `sortDirection`, `cursor`, `pageSize` (1..100). Failed attempts are included; `direction` and `balanceAfter` are
  from the account's point of view (`balanceAfter` comes from the account's ledger entry, so a failed row has none).
- A failed transfer is shown only on the sender's side (history, export, detail): it never reached the target, and showing
  it would leak the sender's state (`InsufficientFunds`) and let anyone write rows into another account's history.
  Failed deposits (no source) stay visible to the account owner.
- Keyset (cursor) paging, not offset: `OFFSET n` reads and discards n rows (slower on deep pages) and shifts when new
  transactions arrive, so rows are skipped or repeated. The cursor stores the last row's sort key and id; the next page
  is `(key, id) > (cursor.key, cursor.id)` (mirrored for descending), served by the `(account, created_at|amount, id)`
  indexes. The id breaks ties between equal keys (same timestamp in a batch, equal amounts). The cursor is opaque
  base64url JSON; a malformed cursor, or one created under another sort, is a 400.
- The account query is a `UNION ALL` of two branches, `source_account_id = id` (Debit) and `target_account_id = id`
  (Credit), so each branch uses its own index instead of an `OR`. Each branch applies the filters, the keyset predicate,
  the order and `LIMIT pageSize + 1`; the outer query orders and limits again. The extra row sets `hasMore`.
  Same-account transfers are rejected, so a row cannot appear in both branches.
- `from`/`to` are Europe/Istanbul business dates, converted with `IBusinessCalendar.StartOfDayUtc`:
  `created_at >= start(from) AND created_at < start(to + 1)`, so a transfer at 00:30 Istanbul time belongs to that day.
- Export streams rows straight from the database (`AsAsyncEnumerable`) into `Response.Body`: a header row, invariant
  culture (ISO 8601 times, `F2` amounts), RFC 4180 quoting for the description, a flush every 500 rows. Memory stays
  flat for any history size. Cursor and page size are ignored. CSV formula injection (OWASP): a description starting
  with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`, so spreadsheets show it as text instead of running it.
- Rejected: offset paging (above); a single `OR` query (one index cannot serve both columns); loading the export into
  memory or a temp file.

## Reports

- **Why a summaries table.** Summary, periodic and stats reports read only `account_daily_summaries`, which every money movement
  updates in the same transaction (atomic `INSERT ... ON CONFLICT DO UPDATE`). Reports then scan at most one row per account,
  day and type instead of aggregating the ledger. Ranges are capped by `Reporting:MaxRangeDays` (366).
- **Scoped vs system-wide.** For an account or customer scope, `TotalIn`/`TotalOut` sum all types, so a transfer shows as out
  for the sender and in for the receiver. System-wide (admin, no filter) a transfer cancels out, so `TotalIn` is deposits only,
  `TotalOut` is withdrawals only, and transfers are reported separately as `InternalTransferVolume`.
- **Counts.** Only the initiating account counts a transaction and its failure, so transfers are never counted twice.
  Failed batches write no item transactions and therefore no summary rows.
- **Stats currency.** Stats are grouped by (type, currency), so amounts of different currencies are never added together.
- **Access.** A customer always gets own data; another customer's `accountId` answers 404, like the history endpoints.
  Admins may narrow by `customerId`/`accountId`.
- **Statement.** Built from ledger entries (not summaries) ordered by `ledger_entries.sequence`, an identity column assigned at insert while
  the account's row lock is held, so the order equals the real balance order (timestamps and v7 ids can tie or invert). The opening balance is the
  `balance_after` of the last entry before the start of the first business day (Europe/Istanbul, converted to UTC), or 0;
  the closing balance is the last line's `balance_after`, or the opening balance when there are no lines.

## API host & error model

- Controllers return `Result` objects; `ApiControllerBase` + `ResultHttpMapper` turn them into HTTP responses.
  Failures become RFC 9457 `ProblemDetails` with a stable `code` and the `traceId`, so the client and the logs
  can be correlated.
- `GlobalExceptionHandler` (`IExceptionHandler`) is the only place that catches unexpected exceptions: 500 with a
  generic message (no stack traces to clients), 400 for malformed requests, and 499 without a body when the
  client disconnects (logged at Information — not a server error).
- Serilog request logging sits outside the exception handler, so each request is logged once with its final status.
- OpenAPI uses the built-in `Microsoft.AspNetCore.OpenApi` + Scalar UI. Rejected: Swashbuckle (no longer in the
  ASP.NET Core template). `docs/openapi.json` is exported from the running app (no build-time generation).
- Docs UI, CORS origins and auto-migration are configuration flags; production defaults are the safe ones
  (docs off, migrations off, no connection string in the committed base `appsettings.json`).
- Business dates use `Europe/Istanbul` through `IBusinessCalendar`; time comes from `TimeProvider`, so tests
  can freeze the clock.

## Security: authentication & authorization

- Behind a reverse proxy, `ForwardedHeaders:Enabled` makes the API trust `X-Forwarded-For`/`-Proto` only from `ForwardedHeaders:KnownNetworks`, so the per-IP `auth` rate limit sees the real client instead of the proxy.
- ASP.NET Core Identity (`AddIdentityCore` + EF stores) for users, roles, password hashing and lockout
  (5 failures → 15 min). Password rules: 8+ chars, upper, lower, digit, symbol; email is unique. The minimum
  length lives in `PasswordRules.MinLength`, shared by the validator and the Identity options.
- Access token: JWT (HS256, 15 min) with short claims `sub`, `email`, `role`, `customer_id`, `pwd_change`.
  JwtBearer runs with `MapInboundClaims = false` and `NameClaimType = sub`, `RoleClaimType = role`, so the claim
  names are the same at issue time, in `CurrentUserService` and in `[Authorize(Roles/Policy)]`.
- Refresh token: 512 random bits, sent only in the `ft_refresh` cookie (HttpOnly, SameSite=Strict,
  Path=`/api/auth`), stored only as a SHA-256 hash. `Secure` follows the request scheme (`Request.IsHttps`): behind a
  TLS-terminating nginx, `X-Forwarded-Proto: https` from the one trusted proxy makes it Secure; the local compose stack
  serves plain `http://localhost`, where Safari drops a Secure cookie and every reload signed the user out. Rejected: refresh token in the JSON body / localStorage
  (readable by XSS). A fast hash is enough because the token is random, not a password.
- Rotation: each refresh revokes the presented token (`ReplacedByTokenHash`) and issues a new one. Presenting
  a *rotated* token again (`ReplacedByTokenHash` set) is treated as theft and revokes every token of the user.
  A token revoked by logout or a password change just returns 401: it is not evidence of replay, and revoking
  the family there would also log out the session that just changed the password.
- Parallel refreshes of the same token: the revoke is an atomic conditional
  `UPDATE ... WHERE id = @id AND revoked_at IS NULL` (`TryRevokeAsync`), a compare-and-swap. Only the request that
  flips `revoked_at` from NULL gets new tokens; the other gets 401. Rejected: an EF concurrency token, which made
  the Application layer catch an EF exception type.
- Login and refresh handle their own transaction (`IHandlesOwnTransaction`): the failed-attempt counter and the
  family revocation must be committed even though the result is a failure.
- Login failures always return the same 401 message, whether the email exists or not.
- Secure by default: `MapControllers().RequireAuthorization()` makes every action require a valid token unless it is
  `[AllowAnonymous]` (login, refresh, logout). `/health` and the docs are not controllers and stay public; unknown
  routes return a normal 404. Policies `AdminOnly`, `CustomerOnly`.
- A global MVC filter blocks tokens with `pwd_change=true` (403, `code = passwordChangeRequired`) except on
  actions marked `[AllowWhenPasswordChangeRequired]` (`me`, `change-password`, `logout`).
- Rate limit `auth`: built-in fixed window, 10 requests/minute per client IP on login/refresh/change-password
  (`RateLimiting:Auth:PermitLimit`), 429 on reject.
- Failed `IdentityResult`s are never ignored: a failed profile update throws (the command transaction rolls the
  password change back with it); a failed lockout-counter update is logged and the login result stays the same.
- Roles `Admin`/`Customer` are reference data seeded with `HasData` in a migration, so they exist however the
  migrations are applied (startup, `dotnet ef database update`, bundle). The admin user needs a configured password,
  so it is created at startup by an idempotent seeder under its own flag `Seed:CreateAdmin`, independent of
  `Database:ApplyMigrationsOnStartup`. The JWT signing key is validated at startup (≥ 32 bytes) and is never in the
  committed base `appsettings.json`.

## Running with Docker

- **Image.** Multi-stage build with the repository root as context; the csproj files and `Directory.*.props` are copied
  first, so `dotnet restore` is cached until a dependency changes. The runtime image is `aspnet:10.0-noble-chiseled-extra`:
  no shell or package manager and non-root by default (smaller attack surface); `extra` adds ICU and tzdata, which
  `Europe/Istanbul` business dates need. No container `HEALTHCHECK` (no curl in a chiseled image); `/health` checks the database.
- **Migrations on startup in compose only.** `Database:ApplyMigrationsOnStartup` stays false in the base config; compose turns
  it on so `docker compose up` works on an empty volume. With several instances, migrations would run as a separate
  deployment step (`dotnet ef migrations bundle`) instead, so instances do not race.
- **Secrets.** Compose reads `.env` (gitignored; `.env.example` is committed) and falls back to documented dev defaults.
  The Npgsql connection string disables GSS encryption, because the chiseled image has no Kerberos library.
- **Demo seed (`Seed:DemoData`).** Skipped when any customer exists. Customers and accounts are created by the normal
  create-customer/create-account handlers, and every deposit, withdrawal and transfer goes through `MoneyMovementProcessor`,
  so balances, ledger entries and daily summaries are written by the same code as real requests and stay consistent.
  The handlers and the processor are built with a backdated seed clock (a `TimeProvider` the seeder moves forward before
  each movement), which spreads ~30 movements per customer over the last 60 days; a fixed `Random` seed makes the history
  repeatable. A few planned edge cases go through the same paths: an account closed with the status handler, one failed
  transaction per failure reason, and a completed and a failed (all-or-nothing) batch. Every step has an expected outcome
  (success or a specific failure reason), and any other outcome throws, so startup fails loudly; the data already committed
  stays and the guard then skips the seed, so a failed demo seed is fixed by resetting the volume (`docker compose down -v`).
  Rejected: raw SQL inserts (would bypass the ledger, summaries and the immutability rules) and seeding over HTTP
  (rate limits, slower, needs a running server).

## Frontend

- **SPA, not Next.js.** `web/` is a Vite + React 19 single-page app with React Router, TanStack Query and CSS Modules.
  Every page sits behind a login and talks to an existing JSON API, so server rendering, server components and a
  server-side session layer would add moving parts without a benefit. API types are generated from
  `docs/openapi.json` (`npm run gen:api`), so the client cannot drift from the DTOs silently.
- **Same origin through nginx.** The image builds the app on `node:24-alpine` and serves `dist/` from
  `nginx-unprivileged` (non-root, port 8080, host port 3000). nginx proxies `/api/` to the API, so there is no CORS and
  the `ft_refresh` cookie (`SameSite=Strict`, path `/api/auth`) is first-party. SPA routes fall back to `index.html`;
  hashed `/assets/` are cached for a year, everything else is revalidated. Headers: CSP (`default-src 'self'`, Google
  Fonts allowed for Instrument Sans, `frame-ancestors 'none'`), `nosniff`, `strict-origin-when-cross-origin`.
- **Forwarded headers.** nginx sets `X-Forwarded-For`/`-Proto`; compose pins the web container to `172.28.0.10` and
  enables `ForwardedHeaders` with `172.28.0.10/32` as the only trusted proxy, so only the nginx container is trusted.
  With `ForwardLimit = 1` only the address nginx appended is used, so a client going through nginx cannot spoof its IP
  for the per-IP `auth` rate limit; a direct call to the published `:8080` is rate-limited by its own address, and its
  `X-Forwarded-For` is ignored. No `depends_on` health condition: the chiseled API image has no shell or curl for a
  healthcheck, and nginx only needs the `api` name to resolve.
- **Session.** The access token lives only in a module variable (never `localStorage`); the refresh token stays in the
  HttpOnly cookie. On start the app calls `/api/auth/refresh` to restore the session (a network error or 429 shows a
  retry screen instead of logging the user out). A 401 triggers one refresh and one retry; refreshes are single-flight,
  so several queries that expire together share one refresh request. That matters because refresh tokens rotate and
  presenting a rotated token revokes the whole family. A rejected refresh clears the session and sends the user to
  `/giris?next=<path>` once; the auth endpoints themselves never trigger a refresh, so it cannot loop.
- **Idempotency in the UI.** A money intent (`useMoneyIntent`) creates its `Idempotency-Key` with
  `crypto.randomUUID()` when the confirm dialog opens and binds it to the parsed request body. A lost response, 5xx or 429
  keeps the dialog open with "Tekrar dene", which resends the same key and body, so the server replays the stored
  outcome (`Idempotency-Replayed: true`) instead of executing twice. Editing the form makes a new intent; a 201, 422 or
  409 ends it. The in-flight guard is a ref, so a double click or Enter + click in the same tick sends one request.
  Money forms are gated on the accounts *data*, not the query status, so a failed background refetch cannot unmount
  an intent and lose its key. Sending money is a modal only (form → confirm → result), opened by "Para gönder" in the
  menu, the phone tab bar and the overview and account pages (the latter preselects the source); there is no transfer
  page, and the old `/transfer?from=<id>` redirects to `/` with the modal open. The modal and its intent live in a
  `SendMoneyProvider` in the app shell, so closing the modal after a lost response (a toast says the outcome is unknown)
  keeps the key, and reopening it with the same body, on any page, resends under that key. A 201, 422 or 409 gives a
  fresh form next time. The modal cannot be closed while a request is in flight. The cash dialog (`features/cash/CashDialog`) serves the admin desk (customer picker) and customers (own
  active accounts, opened from an account page or the overview with the account and mode preselected); like the send
  modal it lives in a shell-level provider, so an unknown outcome keeps its key. It keeps the account it confirmed, so
  the confirm step stays even if the account leaves the active list during a retry.
- **Layout.** Three shell modes: under 600 px a floating top bar (as on a laptop) and a bottom tab bar (the centre "Gönder" opens the modal),
  600–1023 px an icon rail, from 1024 px the full side menu; content is at most 1200 px wide. Histories are day-grouped
  lists (`DayGroupedList`, Istanbul days); cursor pages are appended to one flat list before grouping, so a day cut by a
  page boundary stays one group. The account page shows a day's closing balance (`balanceAfter` of its latest completed
  row) only when the list is newest first and no type/status/amount filter hides rows of that day. Filters: the type is
  a segment, the rest open in a sheet (phone), in place (tablet/laptop) or in a side column (≥ 1280 px), with removable
  chips. A transaction is shown as a receipt (`ReceiptCard`) both in the modal's result step and on
  `/islemler/:number`; "Yazdır / PDF" is `window.print()` with a print stylesheet. "Yeniden gönder" on a failed receipt
  prefills a *new* transfer (a 422 ended the old intent), and is ignored while an unknown outcome's draft is pending.
- **Tests.** Vitest + Testing Library for units and components; Playwright runs against the compose stack (desktop
  Chromium and a 390 px WebKit phone) and checks balances through the API, e.g. that the retry after an aborted
  response debits once. The tests keep one signed-in page per role and navigate client-side: a saved storage state
  cannot be reused per test because the rotated refresh cookie would be replayed, and each page load costs one
  request against the auth limit.

## Scaling path

Measured limit today (see [tests/Load/README.md](../tests/Load/README.md)): with all traffic on five hot accounts,
throughput is bounded by row-lock waits, not by CPU; with traffic spread over many accounts, transfers rarely wait for
each other. The API is stateless apart from the in-memory rate-limit counters, so the next steps are:

1. **More API instances** behind a load balancer. Needed first: a shared rate-limit store (Redis), Data
   Protection keys in a shared store, migrations as a deployment step (`dotnet ef migrations bundle`), and a pool size per
   instance that keeps `instances × Maximum Pool Size` below PostgreSQL's `max_connections` (or PgBouncer in
   transaction mode in front of it).
2. **Read replicas** for history, export and reports (they tolerate a little lag); money movement and idempotency
   lookups stay on the primary.
3. **Asynchronous processing (Approach C) with a transactional outbox.** The API writes the `Pending` transaction and an
   outbox row in one transaction and returns `202`; a worker settles it with the same lock-check-write code and publishes
   the result. Hot accounts then queue in the broker instead of holding HTTP requests and connections.
4. **Monthly partitioning** of `financial_transactions` and `ledger_entries` by `created_at`: old partitions become
   read-only and can be archived; recent queries touch one or two partitions. Needs the partition key in the primary key
   and in the unique indexes (idempotency), so it is a deliberate migration, not a flag.
5. **Summaries for system-wide reports.** The primary key of `account_daily_summaries` starts with `account_id`; an
   admin report over all accounts reads every summary row in the range. A `(date)` index or a per-day system total
   table would be the next step when that table grows.
