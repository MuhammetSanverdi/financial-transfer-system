import { expect, test as base, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import type { components } from '../src/api/schema';

export type Account = components['schemas']['AccountResponse'];
export type HistoryPage = components['schemas']['CursorPagedResponseOfTransactionHistoryItemResponse'];
export type Customer = components['schemas']['CustomerResponse'];
export type CustomerList = components['schemas']['PagedResponseOfCustomerListItemResponse'];

export const DEMO_PASSWORD = 'Demo123!';
export const ADMIN = { email: 'admin@financialtransfer.local', password: 'Admin123!' };
export const demo = (n: number) => `demo${n}@financialtransfer.local`;

const amountFormat = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Same grouping as the UI, e.g. "23.043,30".
export const formatAmount = (amount: number) => amountFormat.format(amount);
// What a user types: "150,25".
export const typed = (amount: number) => amount.toFixed(2).replace('.', ',');
export const unique = (prefix: string) => `${prefix} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

// The auth endpoints allow 10 requests/min per client IP and every test shares one IP,
// so a 429 is waited out (fixed one-minute window) instead of failing the run.
const RATE_LIMIT_WAIT_MS = 75_000;
const RETRY_EVERY_MS = 10_000;

async function untilNotRateLimited(page: Page, attempt: () => Promise<'done' | 'limited'>) {
  const deadline = Date.now() + RATE_LIMIT_WAIT_MS;
  while ((await attempt()) === 'limited') {
    if (Date.now() > deadline) throw new Error('Auth rate limit did not reset in time.');
    await page.waitForTimeout(RETRY_EVERY_MS);
  }
}

/** Full page load; the boot refresh may hit the auth limit, then the boot screen's retry is used. */
export async function openApp(page: Page, path: string) {
  await page.goto(path);
  const booting = page.getByRole('status', { name: 'Oturum yükleniyor' });
  const bootError = page.getByText('Sunucuya ulaşılamadı.');
  let first = true;
  await untilNotRateLimited(page, async () => {
    if (!first) await page.getByRole('button', { name: 'Tekrar dene' }).click();
    first = false;
    await expect(booting).toHaveCount(0, { timeout: 15_000 });
    return (await bootError.isVisible()) ? 'limited' : 'done';
  });
}

async function submitUntilAccepted(page: Page, button: string, done: () => Promise<boolean>) {
  const tooMany = page.getByRole('alert').filter({ hasText: 'Çok fazla deneme' });
  await untilNotRateLimited(page, async () => {
    await page.getByRole('button', { name: button }).click();
    await expect.poll(async () => (await done()) || (await tooMany.isVisible()), { timeout: 15_000 }).toBe(true);
    return (await done()) ? 'done' : 'limited';
  });
}

/** Signs in through the login form; waits out the auth rate limit if needed. */
export async function login(page: Page, email: string, password: string) {
  await openApp(page, '/giris');
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(password);
  await submitUntilAccepted(page, 'Giriş yap', async () => !new URL(page.url()).pathname.startsWith('/giris'));
}

export async function changePassword(page: Page, current: string, next: string) {
  await page.getByLabel('Mevcut şifre').fill(current);
  await page.getByLabel('Yeni şifre', { exact: true }).fill(next);
  await page.getByLabel('Yeni şifre (tekrar)').fill(next);
  await submitUntilAccepted(page, 'Şifreyi değiştir', async () => !new URL(page.url()).pathname.startsWith('/sifre-degistir'));
}

/** Client-side navigation (no reload, so no extra refresh call against the auth limit). */
export async function navigate(page: Page, path: string, { waitForUrl = true } = {}) {
  await page.evaluate((to) => {
    const idx = ((window.history.state as { idx?: number } | null)?.idx ?? 0) + 1;
    window.history.pushState({ usr: null, key: `e2e${idx}`, idx }, '', to);
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
  }, path);
  if (!waitForUrl) return;
  await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(path);
}

/** API calls with the access token the page itself uses, so assertions read the server's truth. */
export class Api {
  private token: string | null = null;

  constructor(
    private readonly request: APIRequestContext,
    page: Page,
  ) {
    page.on('request', (r) => {
      const auth = r.headers()['authorization'];
      if (auth?.startsWith('Bearer ')) this.token = auth.slice('Bearer '.length);
    });
  }

  private headers(extra: Record<string, string> = {}) {
    if (!this.token) throw new Error('No access token captured yet.');
    return { Authorization: `Bearer ${this.token}`, ...extra };
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.request.get(path, { headers: this.headers() });
    expect(response.status(), `GET ${path}`).toBe(200);
    return ((await response.json()) as { data: T }).data;
  }

  async post<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
    const extra: Record<string, string> = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {};
    const response = await this.request.post(path, { headers: this.headers(extra), data: body });
    expect(response.status(), `POST ${path}`).toBe(201);
    return ((await response.json()) as { data: T }).data;
  }

  myAccounts() {
    return this.get<Account[]>('/api/accounts/me');
  }

  async account(id: string) {
    return this.get<Account>(`/api/accounts/${id}`);
  }

  history(accountId: string, query = '') {
    return this.get<HistoryPage>(`/api/accounts/${accountId}/transactions?PageSize=100${query}`);
  }

  async customerByEmail(email: string) {
    const list = await this.get<CustomerList>(`/api/customers?search=${encodeURIComponent(email)}`);
    const item = list.items.find((c) => c.email === email);
    if (!item) throw new Error(`Customer ${email} not found.`);
    return this.get<Customer>(`/api/customers/${item.id}`);
  }
}

export type Session = { page: Page; api: Api };

async function signedIn(browser: Browser, request: APIRequestContext, baseURL: string | undefined, email: string, password: string): Promise<Session> {
  const context = await browser.newContext({ baseURL, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const api = new Api(request, page);
  await login(page, email, password);
  return { page, api };
}

type WorkerFixtures = { customer: Session; admin: Session; apiRequest: APIRequestContext };

/**
 * One signed-in page per role and worker: refresh tokens rotate (a reused one revokes the whole family),
 * so a shared storage state cannot be replayed per test. Tests navigate inside this page instead.
 */
export const test = base.extend<object, WorkerFixtures>({
  apiRequest: [
    async ({ playwright }, use, workerInfo) => {
      const request = await playwright.request.newContext({ baseURL: workerInfo.project.use.baseURL });
      await use(request);
      await request.dispose();
    },
    { scope: 'worker' },
  ],
  customer: [
    async ({ browser, apiRequest }, use, workerInfo) => {
      const session = await signedIn(browser, apiRequest, workerInfo.project.use.baseURL, demo(2), DEMO_PASSWORD);
      await use(session);
      await session.page.context().close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  admin: [
    async ({ browser, apiRequest }, use, workerInfo) => {
      const session = await signedIn(browser, apiRequest, workerInfo.project.use.baseURL, ADMIN.email, ADMIN.password);
      await use(session);
      await session.page.context().close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
});

export { expect };

/** Fills the transfer form and opens the confirm dialog. */
export async function fillTransfer(page: Page, from: Account, target: string, amount: number, description: string) {
  await navigate(page, `/transfer?from=${from.id}`);
  await expect(page.getByRole('heading', { name: 'Transfer', level: 1 })).toBeVisible();
  await page.getByLabel('Alıcı hesap numarası').fill(target);
  // The recipient lookup has answered (masked holder · currency · status).
  await expect(page.getByText(/ · (aktif|pasif)$/)).toBeVisible();
  await page.getByLabel('Tutar', { exact: true }).fill(typed(amount));
  await page.getByLabel('Açıklama (isteğe bağlı)').fill(description);
  await page.getByRole('button', { name: 'Devam et' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Transferi onaylayın' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Opens the "Para gönder" modal on the current page, fills it and continues to the confirm step. */
export async function fillTransferModal(page: Page, from: Account | null, target: string, amount: number, description: string) {
  await page.getByRole('main').getByRole('button', { name: 'Para gönder' }).click();
  const dialog = page.getByRole('dialog', { name: 'Para gönder' });
  await expect(dialog).toBeVisible();
  if (from) {
    await dialog.getByRole('combobox', { name: 'Gönderen hesap' }).click();
    await page.getByRole('option', { name: new RegExp(`•••• ${from.accountNumber.slice(-4)}`) }).click();
  }
  await dialog.getByLabel('Alıcı hesap numarası').fill(target);
  await expect(dialog.getByText(/ · (aktif|pasif)$/)).toBeVisible();
  await dialog.getByLabel('Tutar', { exact: true }).fill(typed(amount));
  await dialog.getByLabel('Açıklama (isteğe bağlı)').fill(description);
  await dialog.getByRole('button', { name: 'Devam et' }).click();
  // Same modal, next step.
  await expect(page.getByRole('dialog', { name: 'Transferi onaylayın' })).toBeVisible();
  return page.getByRole('dialog', { name: 'Transferi onaylayın' });
}

export const mainTry = (accounts: Account[]) => {
  const account = accounts.find((a) => a.currency === 'TRY' && a.status === 'Active');
  if (!account) throw new Error('No active TRY account.');
  return account;
};
