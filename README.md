# FinancialTransfer

Backend for a small money-transfer system: customers, accounts in TRY/USD/EUR, deposits, withdrawals, transfers
(single and batch), transaction history and reports. Built with .NET 10, ASP.NET Core, EF Core and PostgreSQL.

Key properties:

- **Consistent under concurrency.** Every money movement runs in one database transaction with row locks taken in a
  fixed order, so parallel requests cannot overdraw an account, lose an update or deadlock.
- **Auditable.** Every balance change writes an immutable ledger entry; failed attempts are stored as `Failed`
  transactions. Database triggers reject updates and deletes of history.
- **Safe retries.** Money endpoints require an `Idempotency-Key`; a retry replays the stored outcome.
- **Fast reads.** Keyset-paged history, streamed CSV export, reports from per-day summary rows.

Design decisions: [docs/architecture.md](docs/architecture.md). Endpoints: [docs/api.md](docs/api.md)
(OpenAPI: [docs/openapi.json](docs/openapi.json)). A web client is planned as a separate project.

## Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/download) (see `global.json`)
- Docker (Docker Desktop or Docker Engine with the compose plugin)

## Run with Docker Compose

```bash
cp .env.example .env        # optional: change secrets and ports; without it the dev defaults are used
docker compose up --build
```

Compose starts PostgreSQL 17 and the API, applies the migrations, creates the admin user and seeds demo data
(5 customers with about 60 days of history). If port 5432 is already in use on your machine, set another host port,
for example `POSTGRES_PORT=55432 docker compose up --build` (or in `.env`).

| URL | |
|---|---|
| http://localhost:8080/scalar | API reference (Scalar UI), with a "Bearer" auth field |
| http://localhost:8080/openapi/v1.json | OpenAPI document |
| http://localhost:8080/health | Health check (database) |

Stop and delete the data with `docker compose down -v`. The demo seed runs only on an empty database.

### Demo credentials

| Role | Email | Password |
|---|---|---|
| Admin | `admin@financialtransfer.local` (`ADMIN_EMAIL`) | `Admin123!` (`ADMIN_PASSWORD`) |
| Customer | `demo1@financialtransfer.local` … `demo5@financialtransfer.local` | `Demo123!` |

Each demo customer has a TRY account and a USD or EUR account. The admin values come from `.env` or the compose
defaults. Customers created by the admin must change their password on first sign-in.

Quick try:

```bash
TOKEN=$(curl -s http://localhost:8080/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"demo1@financialtransfer.local","password":"Demo123!"}' | jq -r .data.accessToken)
curl -s http://localhost:8080/api/accounts/me -H "Authorization: Bearer $TOKEN" | jq
```

## Run locally (without the API container)

```bash
docker compose up -d postgres          # database only, on localhost:${POSTGRES_PORT:-5432}
ASPNETCORE_ENVIRONMENT=Development dotnet run --project src/Presentation/FinancialTransfer.WebAPI
```

`appsettings.Development.json` points to `localhost:5432`, applies migrations, enables the docs and creates the admin
user. The API listens on http://localhost:5000. Add the demo customers with `dotnet run --project src/Presentation/FinancialTransfer.WebAPI -- --Seed:DemoData=true`; for another database
port, set `ConnectionStrings__FinancialTransferDb`.

## Tests

```bash
dotnet test --solution FinancialTransfer.slnx
```

297 tests: unit tests (domain rules, validators, handlers, decorators) and integration tests that run the API with
`WebApplicationFactory` against a real PostgreSQL started by Testcontainers, so **Docker must be running**. The
integration tests include the concurrency proofs (parallel withdrawals, cross transfers, idempotent retries, a
deactivation racing deposits).

## Load test

A k6 script runs 200 virtual users doing random transfers between the five demo TRY accounts, a worst case for row
locking. k6 runs in a container; the override file lifts the per-user money rate limit
(`RateLimiting__Money__PermitLimit=1000000`):

```bash
docker compose -f docker-compose.yml -f tests/Load/docker-compose.load.yml up -d --build
docker run --rm -i --add-host=host.docker.internal:host-gateway \
  -e BASE_URL=http://host.docker.internal:8080 \
  -v "$PWD/tests/Load:/scripts:ro" grafana/k6:1.4.2 run /scripts/transfers.js
```

Measured on an Apple M4 laptop (Docker Desktop VM: 10 CPUs, 8 GB; API, PostgreSQL and k6 on the same VM):

| VUs | Transfers | Throughput | p95 latency | Error rate (5xx / unexpected) | Invariant check |
|---:|---:|---:|---:|---:|---|
| 200 | 25,432 | 278 req/s | 1.42 s | 0 % / 0 % | Σ TRY balances unchanged (124,650.91); 0 accounts where balance ≠ ledger sum |
| 50 | 32,214 | 356 req/s | 632 ms | 0 % / 0 % | unchanged; 0 mismatches |
| 20 | 38,222 | 424 req/s | 161 ms | 0 % / 0 % | unchanged; 0 mismatches |

No deadlocks, no lost updates, no 5xx. The `p(95)<500 ms` threshold passes at 20 VUs and fails at 50 and 200: with
only five accounts every transfer waits for the previous one on the same rows, so more users add queueing time.
Details, the invariant SQL and the connection-pool finding: [tests/Load/README.md](tests/Load/README.md).

## Project structure

```
src/
  Core/
    FinancialTransfer.Domain/          entities, enums, domain services (no dependencies)
    FinancialTransfer.Application/     CQRS commands/queries, validators, decorators, repository interfaces
  Infrastructure/
    FinancialTransfer.Persistence/     EF Core DbContext, configurations, migrations, repositories, seeder
    FinancialTransfer.Infrastructure/  JWT, ASP.NET Core Identity, current user, business calendar
  Presentation/
    FinancialTransfer.WebAPI/          controllers, filters, exception handler, OpenAPI, Dockerfile
tests/
  FinancialTransfer.UnitTests/
  FinancialTransfer.IntegrationTests/
  Load/                                k6 script and load-test compose override
docs/
  architecture.md  api.md  openapi.json
docker-compose.yml  .env.example  Directory.Build.props  Directory.Packages.props  global.json
```
