# Architecture & Decisions

A short overview of how the system is built and why. Endpoints are described in [api.md](api.md); the load test in
[tests/Load/README.md](../tests/Load/README.md). Turkish version: [architecture.tr.md](architecture.tr.md).

## Architecture

```mermaid
flowchart LR
    WebAPI["WebAPI<br/>controllers, error model, rate limits"] --> Application
    WebAPI --> Persistence
    WebAPI --> Infrastructure
    Persistence["Persistence<br/>EF Core, repositories, migrations, seed"] --> Application
    Infrastructure["Infrastructure<br/>JWT, Identity, current user, calendar"] --> Application
    Application["Application<br/>CQRS handlers, validators, decorators"] --> Domain["Domain<br/>entities, rules"]
```

- **Clean Architecture** in five projects; inner layers never reference outer ones.
- **CQRS without MediatR:** own `ICommand`/`IQuery` handlers injected into controllers. Logging, validation and
  transactions are decorators around them. MediatR was rejected: commercial license and an indirection we do not need.
- **Result pattern:** expected failures are values (`IDataResult<T>` + `ErrorType`) mapped to HTTP status codes;
  exceptions are only for bugs.
- **Rich domain:** `Account.Debit/Credit` enforce balance, status and currency rules.

## Technical choices

| Area | Choice | Why |
|---|---|---|
| Stack | .NET 10, ASP.NET Core, EF Core, PostgreSQL | Strong transactions, row locks, constraints and triggers in one database |
| Money movement | One DB transaction, `SELECT … ORDER BY id FOR NO KEY UPDATE`, checks after the lock | No overdraft or lost update under concurrency; fixed lock order prevents deadlocks; `NO KEY UPDATE` does not block FK inserts |
| History | Immutable ledger (`balance_after` per entry); triggers reject UPDATE/DELETE | Every balance is explainable and cannot be rewritten |
| Failures | Business rejections (insufficient funds, passive account, currency mismatch) are stored as `Failed`; invalid input is only a 400 | Audit trail, support and reports; malformed requests do not fill the table |
| Retries | Required `Idempotency-Key`, unique index + request hash | A repeated request replays the first outcome; a different body with the same key is 409 |
| Batch transfer | All-or-nothing in one transaction; all accounts locked in one ordered statement. A failed batch is kept with its reason, counted as failed in the reports and listed for admins | No partial batches, no deadlocks between batches; rejected batches stay auditable |
| Reads | Keyset paging for history, streamed CSV, per-day summary rows for reports | Stable, fast pages and reports that do not scan the ledger |
| Auth | Identity, 15-min JWT kept in memory, rotating refresh token in an HttpOnly SameSite=Strict cookie | XSS cannot read the refresh token; reuse of a rotated token revokes the session |
| Abuse limits | Rate limits: auth per IP, account lookup and money per user | Brute force, account enumeration and request floods |
| Web | React 19 SPA, TanStack Query, served by nginx on the same origin | No CORS; the cookie stays first-party |
| Delivery | Docker Compose (PostgreSQL, API, nginx + web); migrations and demo seed on startup | One command to run |
| Tests | xUnit unit tests, integration tests on real PostgreSQL (Testcontainers), Playwright e2e, k6 load test | Concurrency and SQL behavior are tested on the real database |

## Concurrency

Three approaches were compared: **pessimistic row locks in one transaction (chosen)**, optimistic concurrency with
retries (retry storms on hot balances), and asynchronous settlement with a queue (more moving parts and eventual
consistency). In the chosen approach:

1. Every account a movement touches is locked in id order, so A→B and B→A queue instead of deadlocking.
2. Balance, status and currency are checked on the locked rows, so nothing changes between check and write.
3. Idempotency is a unique index, so it holds across parallel requests and several API instances.
4. The database is the last guard: `balance >= 0` and `amount > 0` constraints, immutability triggers on history.

Customer and account edits that do not move money use the `xmin` row version instead: a concurrent change returns 409.

## Trade-offs and scaling path

Requests on the same hot account run one after another; the load test measures this worst case. Next steps:

1. More API instances behind a load balancer, with a shared rate-limit store and Data Protection keys.
2. Read replicas for history, export and reports.
3. Asynchronous settlement with a transactional outbox, so hot accounts queue in a broker instead of holding connections.
4. Monthly partitioning of transactions and ledger entries.
