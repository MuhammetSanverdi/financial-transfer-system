import type { Request } from '@playwright/test';
import { DEMO_PASSWORD, demo, expect, fillTransfer, login, mainTry, navigate, test, unique } from './support';

const isTransferPost = (r: Request) => r.method() === 'POST' && r.url().endsWith('/api/transactions/transfers');

test('transfer_doubleSubmitOnSlowNetwork_sendsOneRequest', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const target = mainTry((await admin.api.customerByEmail(demo(3))).accounts).accountNumber;
  const before = mainTry(await api.myAccounts());
  const description = unique('e2e double');

  let posts = 0;
  const count = (r: Request) => {
    if (isTransferPost(r)) posts++;
  };
  page.on('request', count);
  // Slow network: the response arrives a second later.
  await page.route('**/api/transactions/transfers', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });

  try {
    const dialog = await fillTransfer(page, before, target, 3.21, description);
    const confirm = dialog.getByRole('button', { name: 'Onayla ve gönder' });
    await confirm.dblclick();
    await expect(confirm).toBeDisabled();
    await confirm.click({ force: true });
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Transfer gönderildi' })).toBeVisible();
    await page.keyboard.press('Escape');
  } finally {
    page.off('request', count);
    await page.unroute('**/api/transactions/transfers');
  }

  expect(posts).toBe(1);
  expect((await api.history(before.id)).items.filter((t) => t.description === description)).toHaveLength(1);
});

test('amountInput_turkishFormats_parsedOrRejected', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const target = mainTry((await admin.api.customerByEmail(demo(3))).accounts).accountNumber;
  const source = mainTry(await api.myAccounts());
  // The old transfer URL still works: the overview with the modal open and the source preselected.
  await navigate(page, `/transfer?from=${source.id}`, { waitForUrl: false });
  await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe('/');
  const form = page.getByRole('dialog', { name: 'Para gönder' });
  await expect(form.getByRole('combobox', { name: 'Gönderen hesap' })).toContainText(`•••• ${source.accountNumber.slice(-4)}`);
  await form.getByLabel('Alıcı hesap numarası').fill(target);
  const amount = form.getByLabel('Tutar', { exact: true });
  // The confirm step replaces the form inside the same modal.
  const confirm = page.getByRole('dialog', { name: 'Transferi onaylayın' });

  for (const text of ['1.250,50', '1250,5', '1250.50']) {
    await amount.fill(text);
    await form.getByRole('button', { name: 'Devam et' }).click();
    await expect(confirm).toContainText('1.250,50');
    await confirm.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(confirm).toBeHidden();
  }

  for (const text of ['12,345', '-5']) {
    await amount.fill(text);
    await form.getByRole('button', { name: 'Devam et' }).click();
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(confirm).toBeHidden();
  }
  await amount.fill('12,345');
  await form.getByRole('button', { name: 'Devam et' }).click();
  await expect(form.getByText('En fazla 2 ondalık basamak.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('foreignUrls_customer_seesNotFound', async ({ customer, admin }) => {
  const { page } = customer;
  const other = mainTry((await admin.api.customerByEmail(demo(5))).accounts);
  const otherTransaction = (await admin.api.history(other.id)).items[0];

  for (const path of [`/hesaplar/${other.id}`, `/islemler/${otherTransaction.transactionNumber}`, '/yonetim/musteriler']) {
    await navigate(page, path);
    await expect(page.getByRole('heading', { name: 'Sayfa bulunamadı' }), path).toBeVisible();
  }
});

test('session_expiredTokenWithParallelQueries_singleRefresh_thenLoginOnFailure', async ({ page }) => {
  // API calls made with the login's access token answer 401, as if it had just expired.
  let expired: string | null = null;
  let refreshFails = false;
  let refreshes = 0;
  let refreshesAtLogin = 0;
  let rejected = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/api/auth/refresh')) refreshes++;
  });
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/api/auth/login')) {
      const response = await route.fetch();
      const body = (await response.json()) as { data: { accessToken: string } };
      expired = body.data.accessToken;
      refreshesAtLogin = refreshes;
      return route.fulfill({ response });
    }
    if (url.endsWith('/api/auth/refresh') && refreshFails) {
      return route.fulfill({ status: 401, contentType: 'application/problem+json', body: '{"status":401}' });
    }
    const auth = route.request().headers()['authorization'];
    // The accounts list still gets through; the token "expires" right before the queries that follow it.
    const expiredNow = expired !== null && auth === `Bearer ${expired}` && !url.endsWith('/api/accounts/me');
    if (expiredNow || (refreshFails && auth)) {
      rejected++;
      return route.fulfill({ status: 401, contentType: 'application/problem+json', body: '{"status":401}' });
    }
    return route.continue();
  });

  await login(page, demo(5), DEMO_PASSWORD);
  // The overview's queries all hit 401 together, share one refresh, then succeed.
  await expect(page.getByRole('heading', { name: 'Hesaplarım', level: 2 })).toBeVisible();
  await expect(page.locator('section').filter({ hasText: 'Son hareketler' }).locator('[data-tx-row]').first()).toBeVisible();
  expect(rejected).toBeGreaterThan(1);
  expect(refreshes - refreshesAtLogin).toBe(1);

  // A rejected refresh lands on the login page once, keeping where the user was going.
  refreshFails = true;
  const before = refreshes;
  await navigate(page, '/raporlar', { waitForUrl: false });
  await expect(page).toHaveURL(/\/giris\?next=%2Fraporlar$/);
  // Settled on the login page: no request in flight, so a loop would have shown up as more refreshes.
  await expect(page.getByRole('heading', { name: 'Giriş yapın' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(refreshes - before).toBe(1);
  await expect(page).toHaveURL(/\/giris\?next=%2Fraporlar$/);
});
