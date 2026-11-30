# Load test (k6)

`transfers.js` hammers the transfer endpoint with random transfers between the TRY accounts of the five demo
customers. Five accounts on purpose: every transfer locks two of them, so this is a worst-case **hot-row**
test of the locking strategy, not a throughput benchmark of independent accounts.

- `setup()` logs in `demo1..demo5@financialtransfer.local` and collects each user's TRY account id and number.
- Scenario `ramping-vus`: 0 → 200 VUs over 30 s, then 200 VUs for 60 s (override the VU count with `-e VUS=50`).
- Each iteration: `POST /api/transactions/transfers`, random amount 1–50, random sender and receiver (never the same),
  fresh `Idempotency-Key`. `201` (completed) and `422` (recorded as `Failed`, e.g. insufficient funds) are expected.
- Thresholds: `server_errors` (share of 5xx responses) `rate==0`; `http_req_duration{name:transfer}` `p(95)<500`.
- `teardown()` reads `GET /api/accounts/me` for every user and logs the total TRY balance, which must equal the
  total logged by `setup()`.

## Run

The per-user money rate limit (30 requests / 10 s by default) would turn most requests into 429. The override file
`docker-compose.load.yml` raises it with `RateLimiting__Money__PermitLimit=1000000`. The auth limit (10/min per IP)
is not changed; `setup()` logs in only five times.

```bash
# from the repository root; fresh database with demo data
docker compose -f docker-compose.yml -f tests/Load/docker-compose.load.yml down -v
docker compose -f docker-compose.yml -f tests/Load/docker-compose.load.yml up -d --build
curl -s http://localhost:8080/health   # wait for "Healthy"

# k6 runs in a container, no local install needed
docker run --rm -i --add-host=host.docker.internal:host-gateway \
  -e BASE_URL=http://host.docker.internal:8080 \
  -v "$PWD/tests/Load:/scripts:ro" grafana/k6:1.4.2 run /scripts/transfers.js
```

Set `POSTGRES_PORT` (for example `POSTGRES_PORT=55432`) when a local PostgreSQL already uses 5432.

## Invariant check (after the run)

```bash
docker compose exec -T postgres psql -U postgres -d financial_transfer
```

```sql
-- 1. Money is conserved: compare with the "Total TRY balance before" line of the k6 output.
SELECT currency, SUM(balance) AS total FROM accounts GROUP BY currency ORDER BY currency;

-- 2. Every balance equals its ledger (credits - debits). Must return 0 rows.
SELECT a.id
FROM accounts a
LEFT JOIN (SELECT account_id, SUM(CASE direction WHEN 2 THEN amount ELSE -amount END) s
           FROM ledger_entries GROUP BY account_id) l ON l.account_id = a.id
WHERE a.balance <> COALESCE(l.s, 0);

-- 3. No negative balance (also a check constraint). Must return 0.
SELECT COUNT(*) FROM accounts WHERE balance < 0;

-- 4. Outcome of the load-test transfers (2 = Completed, 3 = Failed).
SELECT status, COUNT(*) FROM financial_transactions WHERE description = 'k6 load test' GROUP BY status;
```

Stop and remove the stack with `docker compose -f docker-compose.yml -f tests/Load/docker-compose.load.yml down -v`.

## Measured results

Environment: Apple M4 laptop, Docker Desktop VM with 10 CPUs and 8 GB RAM; API, PostgreSQL 17 and k6 all on that VM.
Fresh database for the 200-VU run; the 50- and 20-VU runs followed on the same database.
`RPS` is completed requests per second over the whole run (ramp-up included).

| VUs | Requests | RPS | p50 | p95 | max | 5xx | Other unexpected | Invariants |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 200 | 25,432 | 278 | 583 ms | 1.42 s | 5.3 s | 0 | 0 | total unchanged, 0 mismatched accounts, 0 negative |
| 50 | 32,214 | 356 | 17 ms | 632 ms | 4.9 s | 0 | 0 | total unchanged, 0 mismatched accounts |
| 20 | 38,222 | 424 | 15 ms | 161 ms | 0.8 s | 0 | 0 | total unchanged, 0 mismatched accounts |

All 25,432 transfers of the 200-VU run are `Completed` (balances stay far above 50). Total TRY balance before and
after: `124650.91`.

**Reading the numbers.** The `p(95)<500` threshold passes at 20 VUs and fails at 50 and 200. This is the expected
behaviour of pessimistic locking on five hot rows: during the 200-VU run, sampling `pg_stat_activity` showed 30–47 of
the 50 connections waiting on `Lock/transactionid`, i.e. on another transfer's row lock. Throughput is bounded by how
fast transfers on the same accounts can run one after another, so extra VUs only add queueing time
(latency ≈ VUs / throughput, Little's law), and throughput even drops as more waiters compete for the lock manager.
With realistic traffic spread over many accounts, transfers rarely wait for each other. The point of this test is
that under maximum contention there are no deadlocks, no 5xx, no lost updates and the ledger still matches.

**Finding: connection pool vs `max_connections`.** The first run used Npgsql's default pool size (100), which equals
PostgreSQL's default `max_connections` (100). Results: 178 RPS, p95 3.6 s, max 15 s; and when one extra client
(a `psql` session) was connected, 75 % of the requests failed with `53300: sorry, too many clients already` (500).
The compose connection string now sets `Maximum Pool Size=50`, which leaves room for other clients (migrations, admin
sessions, a second API instance). The next run measured 278 RPS and p95 1.42 s, consistent with fewer connections
fighting over the same rows.
