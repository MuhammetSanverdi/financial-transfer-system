// k6 load test: random transfers between the TRY accounts of the five demo customers.
// See tests/Load/README.md for how to run it and how to check the invariants afterwards.
import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const PASSWORD = __ENV.DEMO_PASSWORD || 'Demo123!';
const USERS = [1, 2, 3, 4, 5].map((n) => `demo${n}@financialtransfer.local`);

const VUS = Number(__ENV.VUS || 200);

const serverErrors = new Rate('server_errors');
// 201 = completed, 422 = recorded as Failed (e.g. insufficient funds); anything else counts as a failed request.
const transferStatuses = http.expectedStatuses(201, 422);

export const options = {
  scenarios: {
    transfers: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: VUS },
        { duration: '60s', target: VUS },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    server_errors: ['rate==0'],
    'http_req_duration{name:transfer}': ['p(95)<500'],
  },
};

function jsonHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function getTryAccounts(token) {
  const res = http.get(`${BASE_URL}/api/accounts/me`, { headers: jsonHeaders(token), tags: { name: 'accounts' } });
  if (res.status !== 200) throw new Error(`GET /api/accounts/me failed: ${res.status} ${res.body}`);
  return res.json('data').filter((a) => a.currency === 'TRY' && a.status === 'Active');
}

export function setup() {
  const users = USERS.map((email) => {
    const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email, password: PASSWORD }),
      { headers: jsonHeaders(), tags: { name: 'login' } });
    if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${res.body}`);
    const token = res.json('data.accessToken');
    const account = getTryAccounts(token)[0];
    return { email, token, accountId: account.id, accountNumber: account.accountNumber };
  });

  const total = users.reduce((sum, u) => sum + getTryAccounts(u.token).reduce((s, a) => s + a.balance, 0), 0);
  console.log(`Total TRY balance before: ${total.toFixed(2)}`);
  return { users };
}

export default function (data) {
  const users = data.users;
  const from = Math.floor(Math.random() * users.length);
  let to = Math.floor(Math.random() * (users.length - 1));
  if (to >= from) to += 1;

  const sender = users[from];
  const amount = Math.floor(Math.random() * 50) + 1;
  const body = JSON.stringify({
    sourceAccountId: sender.accountId,
    targetAccountNumber: users[to].accountNumber,
    amount,
    description: 'k6 load test',
  });
  const headers = jsonHeaders(sender.token);
  headers['Idempotency-Key'] = crypto.randomUUID();

  const res = http.post(`${BASE_URL}/api/transactions/transfers`, body, {
    headers,
    tags: { name: 'transfer' },
    responseCallback: transferStatuses,
  });
  serverErrors.add(res.status >= 500);
  check(res, { 'status is 201 or 422': (r) => r.status === 201 || r.status === 422 });
}

export function teardown(data) {
  let total = 0;
  for (const u of data.users) {
    const balance = getTryAccounts(u.token).reduce((s, a) => s + a.balance, 0);
    console.log(`${u.email}: ${balance.toFixed(2)} TRY`);
    total += balance;
  }
  console.log(`Total TRY balance after: ${total.toFixed(2)}`);
}
