# API reference

Base URL (compose): `http://localhost:8080`. Interactive docs: `/scalar` (Scalar UI) and `/openapi/v1.json`, both only
when `Docs:Enabled=true` (on in compose). The exported document is [`openapi.json`](openapi.json).

## Conventions

- **Auth.** `Authorization: Bearer <accessToken>` on every endpoint except login, refresh and logout. The access token
  (JWT, 15 min) comes from login/refresh/change-password; the refresh token is only in the `ft_refresh` cookie
  (HttpOnly, Secure, SameSite=Strict, path `/api/auth`).
- **Roles.** `Admin`, `Customer`. "Any" = any signed-in user. Customers only see their own data; another customer's
  account, transaction or report scope answers **404** (not 403), so ids cannot be probed.
- **Forced password change.** A user created by an admin must change the password first: until then every endpoint
  except `GET /api/auth/me`, `POST /api/auth/change-password` and `POST /api/auth/logout` returns 403
  `passwordChangeRequired`.
- **JSON.** camelCase, enums as strings (`"TRY"`, `"Completed"`), timestamps UTC ISO 8601, dates `yyyy-MM-dd`
  (business dates in Europe/Istanbul). Amounts are decimals with at most 2 fraction digits.
- **Success body.** `{ "data": ..., "isSuccess": true, "message": null, "errorType": "None", "errors": null }`.
- **Rate limits** (429): `auth` 10/min per IP (login, refresh, change-password); `lookup` 30/min per user;
  `money` 30 per 10 s per user (deposits, withdrawals, transfers, batch).
- Every endpoint can also return 401 (no/invalid token) and 403 (wrong role or password change required) unless it is
  anonymous; these are not repeated in the table.

## Endpoints

### Auth

| Method | Route | Role | Description | Success | Errors |
|---|---|---|---|---|---|
| POST | `/api/auth/login` | anonymous | Email + password → access token, sets refresh cookie | 200 | 400, 401, 429 |
| POST | `/api/auth/refresh` | anonymous | Rotates the refresh cookie, new access token | 200 | 401, 429 |
| POST | `/api/auth/logout` | anonymous | Revokes the cookie's refresh token, clears the cookie | 204 | – |
| POST | `/api/auth/change-password` | Any | Changes the password, revokes other sessions, returns new tokens | 200 | 400, 404, 429 |
| GET | `/api/auth/me` | Any | Current user profile | 200 | 404 |

### Customers (admin)

| Method | Route | Role | Description | Success | Errors |
|---|---|---|---|---|---|
| POST | `/api/customers` | Admin | Creates a customer and its login (must change password) | 201 | 400, 409 |
| GET | `/api/customers?search=&page=&pageSize=` | Admin | Offset-paged list, prefix search on name, email, identity number | 200 | 400 |
| GET | `/api/customers/{id}` | Admin | Customer with its accounts | 200 | 404 |
| PUT | `/api/customers/{id}` | Admin | Updates contact details (and the login email) | 200 | 400, 404, 409 |
| POST | `/api/customers/{customerId}/accounts` | Admin | Opens an account for a customer | 201 | 400, 404 |
| GET | `/api/customers/{customerId}/accounts` | Admin | Accounts of a customer | 200 | 404 |

### Accounts

| Method | Route | Role | Description | Success | Errors |
|---|---|---|---|---|---|
| POST | `/api/accounts` | Customer | Opens an own account (`name`, `currency`) | 201 | 400 |
| GET | `/api/accounts/me` | Customer | Own accounts with balances | 200 | – |
| GET | `/api/accounts/lookup?accountNumber=` | Customer | Masked holder name, currency, active flag of a transfer target | 200 | 400, 404, 429 |
| GET | `/api/accounts/{id}` | Admin, Customer (own) | Account detail and balance | 200 | 404 |
| PATCH | `/api/accounts/{id}/status` | Admin | `{"status":"Active"\|"Passive"}` | 200 | 400, 404 |
| GET | `/api/accounts/{id}/transactions` | Admin, Customer (own) | History with filters and cursor paging (see below) | 200 | 400, 404 |
| GET | `/api/accounts/{id}/transactions/export` | Admin, Customer (own) | Same filters, streamed as CSV (`text/csv`) | 200 | 400, 404 |

### Transactions

| Method | Route | Role | Description | Success | Errors |
|---|---|---|---|---|---|
| POST | `/api/transactions/deposits` | Admin (any account), Customer (own) | `{accountId, amount, description?}` | 201 | 400, 404, 409, 422, 429 |
| POST | `/api/transactions/withdrawals` | Admin (any account), Customer (own) | `{accountId, amount, description?}` | 201 | 400, 404, 409, 422, 429 |
| POST | `/api/transactions/transfers` | Customer | `{sourceAccountId, targetAccountNumber, amount, description?}` | 201 | 400, 404, 409, 422, 429 |
| POST | `/api/transactions/transfers/batch` | Customer | `{sourceAccountId, items:[{targetAccountNumber, amount}], description?}`, all or nothing | 201 | 400, 404, 409, 422, 429 |
| GET | `/api/transactions` | Admin | All transactions, same filters as history, optional `customerId` | 200 | 400 |
| GET | `/api/transactions/{transactionNumber}` | Admin, Customer (own source, or own target unless a failed transfer) | Transaction with the caller's own ledger entries (admin: all) | 200 | 404 |

### Batch transfers (admin)

| Method | Route | Role | Description | Success | Errors |
|---|---|---|---|---|---|
| GET | `/api/transfer-batches?status=&page=&pageSize=` | Admin | Offset-paged list, newest first, completed and failed; source account, customer, item count, total, failure reason | 200 | 400 |
| GET | `/api/transfer-batches/{id}` | Admin | The batch with its items (transaction number, target, amount); a failed batch has no items | 200 | 404 |

All four `POST` routes require an `Idempotency-Key` header. A business failure (insufficient funds, passive account,
currency mismatch) is stored as a `Failed` transaction and returned as **422** with that transaction in `data`.

### Reports

Customers always get their own data; admins see everything and may narrow with `customerId` or `accountId`.
`from`/`to` are business dates, at most 366 days apart.

| Method | Route | Role | Description | Success | Errors |
|---|---|---|---|---|---|
| GET | `/api/reports/summary?from=&to=&accountId=&customerId=` | Any | Total in / out / net per currency | 200 | 400, 404 |
| GET | `/api/reports/periodic?period=Daily\|Weekly\|Monthly&from=&to=&accountId=&customerId=` | Any | Totals per day, ISO week or month | 200 | 400, 404 |
| GET | `/api/reports/accounts/{id}/statement?from=&to=` | Admin, Customer (own) | Opening balance, ledger lines, closing balance | 200 | 400, 404 |
| GET | `/api/reports/transaction-stats?from=&to=&accountId=&customerId=` | Any | Completed vs failed counts and amounts by type and currency | 200 | 400, 404 |

Other routes: `GET /health` (anonymous, checks the database).

## Status codes

| Code | `code` | Meaning |
|---|---|---|
| 400 | `validation` | Invalid input; `errors` holds the messages per field |
| 401 | `unauthorized` (login/refresh only) | Missing or expired token, wrong credentials |
| 403 | – / `passwordChangeRequired` | Wrong role, or the password must be changed first |
| 404 | `notFound` | Not found, or not yours |
| 409 | `conflict` | Duplicate (email, identity number), idempotency key reused with another payload, concurrent update |
| 422 | `businessRule` | Money movement rejected by a business rule; recorded as `Failed` |
| 429 | – | Rate limit exceeded |
| 500 | – | Unexpected error (generic message, no internals) |

## Error format

Errors are RFC 9457 `application/problem+json` with a stable `code` and the `traceId` (also in the server logs).

```json
{
  "type": "https://httpstatuses.io/400",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "traceId": "00-ade8292f3743f18f9a9f087928d683d6-764542ff47b3b3de-00",
  "code": "validation",
  "errors": { "amount": ["Amount must have at most 2 decimal places."] }
}
```

A rejected money movement carries the stored `Failed` transaction:

```json
{
  "type": "https://httpstatuses.io/422",
  "title": "Insufficient funds.",
  "status": 422,
  "traceId": "00-71d3987c0f596bbfc1468b7fb3bcf1c3-3c204c77c95b8a9d-00",
  "code": "businessRule",
  "data": {
    "transactionId": "01a22d97-9f36-7608-a154-1820a30f19dd",
    "transactionNumber": "FT20261130TX2P1TCANF",
    "type": "Transfer",
    "status": "Failed",
    "amount": 900000,
    "currency": "TRY",
    "failureReason": "InsufficientFunds",
    "createdAt": "2026-11-30T17:54:01.1420465Z",
    "completedAt": null
  }
}
```

## Idempotency

Every money `POST` needs `Idempotency-Key: <UUID>`, generated once per user intent and reused on retries.
Keys are scoped per user and per endpoint type: single movements and batches keep separate key spaces.

```bash
KEY=$(uuidgen)
curl -X POST http://localhost:8080/api/transactions/transfers \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -H "Idempotency-Key: $KEY" \
  -d '{"sourceAccountId":"01a22d92-ad32-781f-bc99-2a2d343ef079","targetAccountNumber":"9606057903695905","amount":25.50,"description":"Dinner"}'
```

| Request | Response |
|---|---|
| First request | `201 Created`, `Location: /api/transactions/FT20261130C8EGJ3E187` (single movements; batch has no Location) (or 422 if it failed) |
| Same key, same body (retry) | The stored outcome with its original status (201 or 422) and `Idempotency-Replayed: true`; nothing is executed again |
| Same key, different body | `409` `conflict` — "This Idempotency-Key was already used with a different request." |
| Missing or non-UUID key | `400` `validation` |

Two identical requests that arrive at the same time are also safe: the unique index on `(user, key)` lets only one
insert win, and the other request replays the winner's outcome.

## Cursor paging (history)

`GET /api/accounts/{id}/transactions` and `GET /api/transactions` accept `from`, `to` (business dates), `type`
(`Deposit|Withdrawal|Transfer`), `status` (`Pending|Completed|Failed`), `minAmount`, `maxAmount`,
`sortBy` (`CreatedAt|Amount`), `sortDirection` (`Asc|Desc`), `pageSize` (1–100) and `cursor`.

```bash
curl "http://localhost:8080/api/accounts/$ACCOUNT_ID/transactions?sortBy=CreatedAt&sortDirection=Desc&pageSize=2" \
  -H "Authorization: Bearer $TOKEN"
```

```json
{
  "data": {
    "items": [
      {
        "transactionId": "01a22d97-882f-77e3-bbea-69ad2451304d",
        "transactionNumber": "FT20261130C8EGJ3E187",
        "type": "Transfer",
        "status": "Completed",
        "direction": "Debit",
        "amount": 25.5,
        "currency": "TRY",
        "balanceAfter": 22702.8,
        "counterpartyAccountNumber": "9606057903695905",
        "description": "Dinner",
        "failureReason": null,
        "createdAt": "2026-11-30T17:53:55.247767Z",
        "completedAt": "2026-11-30T17:53:55.252318Z",
        "sourceAccountNumber": null,
        "targetAccountNumber": null
      }
    ],
    "nextCursor": "eyJTb3J0QnkiOjEsIlNvcnREaXJlY3Rpb24iOjIs...",
    "hasMore": true
  },
  "isSuccess": true,
  "message": null,
  "errorType": "None",
  "errors": null
}
```

In an account's history, `direction`, `balanceAfter` and `counterpartyAccountNumber` are relative to that account and
`sourceAccountNumber`/`targetAccountNumber` are null. `GET /api/transactions` has no account perspective: there the
first three are null and both account numbers are filled (a deposit has no source, a withdrawal no target).

Pass `nextCursor` back unchanged with the **same filters and sort** to get the next page; stop when `hasMore` is
false. The cursor is opaque; a malformed cursor or one from another sort returns 400. New transactions arriving
between requests do not shift or repeat rows (keyset, not offset).
