import { demo, expect, fillTransfer, formatAmount, mainTry, navigate, test, unique, type Session } from './support';

async function recipientNumber(admin: Session) {
  const customer = await admin.api.customerByEmail(demo(3));
  return mainTry(customer.accounts).accountNumber;
}

test('transfer_happyPath_balanceDropsOnce', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = 12.34;
  const description = unique('e2e happy');

  const dialog = await fillTransfer(page, before, target, amount, description);
  await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();

  await expect(page.getByRole('heading', { name: 'Transfer gönderildi' })).toBeVisible();
  const after = await api.account(before.id);
  expect(after.balance).toBeCloseTo(before.balance - amount, 2);
  const rows = (await api.history(before.id)).items.filter((t) => t.description === description);
  expect(rows).toHaveLength(1);
  expect(rows[0].status).toBe('Completed');
});

test('transfer_networkRetry_sameKey_noDoubleDebit', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = 7.5;
  const description = unique('e2e retry');

  // The first request reaches the server and executes; the browser only sees a network error.
  const keys: string[] = [];
  await page.route('**/api/transactions/transfers', async (route) => {
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length === 1) {
      await route.fetch();
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });

  try {
    const dialog = await fillTransfer(page, before, target, amount, description);
    await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();
    const retry = dialog.getByRole('button', { name: 'Tekrar dene' });
    await expect(retry).toBeVisible();
    // The lost request was executed by the server already.
    expect((await api.account(before.id)).balance).toBeCloseTo(before.balance - amount, 2);

    const replayed = page.waitForResponse((r) => r.url().endsWith('/api/transactions/transfers') && r.request().method() === 'POST');
    await retry.click();
    const response = await replayed;
    expect(response.headers()['idempotency-replayed']).toBe('true');
  } finally {
    await page.unroute('**/api/transactions/transfers');
  }

  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
  await expect(page.getByRole('heading', { name: 'Transfer gönderildi' })).toBeVisible();
  await expect(page.getByText('Bu işlem daha önce kaydedilmişti; ikinci kez yapılmadı.')).toBeVisible();

  const after = await api.account(before.id);
  expect(after.balance).toBeCloseTo(before.balance - amount, 2);
  const rows = (await api.history(before.id)).items.filter((t) => t.description === description);
  expect(rows).toHaveLength(1);
});

test('transfer_insufficientFunds_showsReasonAndHistoryRow', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = Math.floor(before.balance) + 1000;
  const description = unique('e2e funds');

  const dialog = await fillTransfer(page, before, target, amount, description);
  await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();

  await expect(page.getByRole('heading', { name: 'Transfer gerçekleşmedi' })).toBeVisible();
  await expect(page.getByText('Gerçekleşmedi · yetersiz bakiye')).toBeVisible();
  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance, 2);

  await navigate(page, `/hesaplar/${before.id}`);
  const row = page.getByRole('row').filter({ hasText: description });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Gerçekleşmedi');
  await expect(row).toContainText('yetersiz bakiye');
  await expect(row).toContainText(formatAmount(amount));
});
