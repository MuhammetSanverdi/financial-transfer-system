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
- `ResultFactory.Failure<TResponse>` exists only for decorators, which know just `TResponse`: it returns an
  `ErrorResult` or, via `Activator.CreateInstance`, an `ErrorDataResult<T>`. It runs only on failures, so there is
  no caching. Handlers build their error results directly.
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
  `SELECT … FOR NO KEY UPDATE` lock used by money commands.
- Foreign keys are `Restrict`: financial history is never deleted by cascade.
- Indexes follow the queries: `(account, created_at, id)` for keyset history, `(status|type, created_at)` for
  admin lists and stats, `(customer_id)` and `(last_name, first_name)` for lookups.
- Integration tests run against a real PostgreSQL (Testcontainers), not the in-memory provider, because
  triggers, constraints, locking and `xmin` only exist in the real database. Rejected: Respawn — tables are
  reset with `TRUNCATE` (row triggers block `DELETE`).

## API host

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

## Authentication & authorization

- ASP.NET Core Identity (`AddIdentityCore` + EF stores) for users, roles, password hashing and lockout
  (5 failures → 15 min). Password rules: 8+ chars, upper, lower, digit, symbol; email is unique. The minimum
  length lives in `PasswordRules.MinLength`, shared by the validator and the Identity options.
- Access token: JWT (HS256, 15 min) with short claims `sub`, `email`, `role`, `customer_id`, `pwd_change`.
  JwtBearer runs with `MapInboundClaims = false` and `NameClaimType = sub`, `RoleClaimType = role`, so the claim
  names are the same at issue time, in `CurrentUserService` and in `[Authorize(Roles/Policy)]`.
- Refresh token: 512 random bits, sent only in the `ft_refresh` cookie (HttpOnly, Secure, SameSite=Strict,
  Path=`/api/auth`), stored only as a SHA-256 hash. Rejected: refresh token in the JSON body / localStorage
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
- Rate limit `auth`: built-in fixed window, 10 requests/minute per client IP on login/refresh/change-password,
  429 on reject.
- Failed `IdentityResult`s are never ignored: a failed profile update throws (the command transaction rolls the
  password change back with it); a failed lockout-counter update is logged and the login result stays the same.
- Roles `Admin`/`Customer` are reference data seeded with `HasData` in a migration, so they exist however the
  migrations are applied (startup, `dotnet ef database update`, bundle). The admin user needs a configured password,
  so it is created at startup by an idempotent seeder under its own flag `Seed:CreateAdmin`, independent of
  `Database:ApplyMigrationsOnStartup`. The JWT signing key is validated at startup (≥ 32 bytes) and is never in the
  committed base `appsettings.json`.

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

## Accounts

- Ownership is checked in one place (`AccountAccessGuard`): admins see every account, customers only their own.
  A foreign account returns 404, not 403, so account ids cannot be probed.
- `LockForUpdateAsync` runs `SELECT … ORDER BY id FOR NO KEY UPDATE` inside the caller's transaction (pessimistic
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
  and is rate limited per user (30/min) against enumeration.

## Money movement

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
  replays the committed outcome instead of returning an error. The constraint name is read from the exception's
  `Data`, so the Application layer needs no Npgsql reference.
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

## Batch transfer

- `POST /api/transactions/transfers/batch` (customers only, `money` rate limit): one own source account pays up to
  `Transactions:MaxBatchSize` (default 100) distinct target account numbers, all or nothing. The validator checks the
  size, duplicate targets and each item's amount (same rules as a single transfer); the handler resolves the numbers to
  ids (untracked, unknown → 404) and rejects the source as a target with 400.
- `MoneyMovementProcessor.ExecuteBatchAsync`: idempotency lookup on `transfer_batches` → begin transaction → insert the
  `Pending` batch → one `LockForUpdateAsync` call with the source and all targets (one id-ordered lock set, so two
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
- Rejected: a separate transaction per item (partial batches); a second database transaction to record the failure
  (unneeded, since nothing is written before the checks pass); locking accounts one by one (deadlock risk).

## Concurrency proof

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

## History

- Routes: `GET /api/accounts/{id}/transactions` (admin any, customer own; foreign account → 404 via `AccountAccessGuard`),
  `GET /api/accounts/{id}/transactions/export` (CSV), `GET /api/transactions` (admin, optional `customerId`),
  `GET /api/transactions/{transactionNumber}` (customer only if the source or target account is its own, else 404).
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
  flat for any history size. Cursor and page size are ignored. Not handled: CSV formula injection (a description
  starting with `=` opens as a formula in spreadsheets).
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
- **Caching.** Report endpoints use the `reports` output-cache policy (default 30 s, `Reporting:CacheSeconds`, 0 disables).
  The built-in policy skips requests with an Authorization header, so a custom policy is used. The cache key varies by the
  full query string and by the user's `sub`, so one user's report is never served to another. The cache is per instance
  (in memory); reports may be up to the cache lifetime stale.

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
  repeatable. Any creation or movement that does not succeed throws, so startup fails loudly; the data already committed
  stays and the guard then skips the seed, so a failed demo seed is fixed by resetting the volume (`docker compose down -v`).
  Rejected: raw SQL inserts (would bypass the ledger, summaries and the immutability rules) and seeding over HTTP
  (rate limits, slower, needs a running server).
