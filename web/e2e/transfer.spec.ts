import { demo, expect, fillTransfer, formatAmount, mainTry, navigate, openSendMoney, test, unique, type Session } from './support';

async function recipientNumber(admin: Session) {
  const customer = await admin.api.customerByEmail(demo(3));
  return mainTry(customer.accounts).accountNumber;
}

test('transfer_happyPath_fromMenu_balanceDropsOnce', async ({ customer, admin }) => {
  const { page, api } = customer;
  // The menu item opens the modal on any page, without leaving it.
  await navigate(page, '/raporlar');
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = 12.34;
  const description = unique('e2e happy');

  const dialog = await fillTransfer(page, before, target, amount, description);
  await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();

  await expect(page.getByRole('dialog', { name: 'Transfer gönderildi' })).toBeVisible();
  await expect(page).toHaveURL(/\/raporlar$/);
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
  const done = page.getByRole('dialog', { name: 'Transfer gönderildi' });
  await expect(done).toBeVisible();
  await expect(done.getByText('Bu işlem daha önce kaydedilmişti; ikinci kez yapılmadı.')).toBeVisible();

  const after = await api.account(before.id);
  expect(after.balance).toBeCloseTo(before.balance - amount, 2);
  const rows = (await api.history(before.id)).items.filter((t) => t.description === description);
  expect(rows).toHaveLength(1);
});

test('transfer_lostResponse_closeNavigateReopen_sameKey', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = 1.11;
  const description = unique('e2e reopen');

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
    let dialog = await fillTransfer(page, before, target, amount, description, { via: 'page' });
    await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();
    await expect(dialog.getByRole('button', { name: 'Tekrar dene' })).toBeVisible();

    // Closing keeps the intent; a sticky toast says the outcome is unknown.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Son transferin sonucu bilinmiyor.')).toBeVisible();

    // Another page, the menu: the form comes back as sent, so the same body goes out under the same key
    // and the server replays instead of debiting again.
    await navigate(page, '/raporlar');
    const form = await openSendMoney(page);
    await expect(form.getByRole('combobox', { name: 'Gönderen hesap' })).toContainText(`•••• ${before.accountNumber.slice(-4)}`);
    await expect(form.getByLabel('Alıcı hesap numarası')).toHaveValue(target.replace(/(\d{4})(?=\d)/g, '$1 '));
    await expect(form.getByLabel('Tutar', { exact: true })).toHaveValue('1,11');
    await expect(form.getByLabel('Açıklama (isteğe bağlı)')).toHaveValue(description);
    await form.getByRole('button', { name: 'Devam et' }).click();
    dialog = page.getByRole('dialog', { name: 'Transferi onaylayın' });
    await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();
    await expect(page.getByRole('dialog', { name: 'Transfer gönderildi' })).toBeVisible();
  } finally {
    await page.unroute('**/api/transactions/transfers');
  }

  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance - amount, 2);
  expect((await api.history(before.id)).items.filter((t) => t.description === description)).toHaveLength(1);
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

  const failed = page.getByRole('dialog', { name: 'Transfer gerçekleşmedi' });
  await expect(failed).toBeVisible();
  await expect(failed.getByText('Neden: yetersiz bakiye.')).toBeVisible();
  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance, 2);
  await failed.getByRole('button', { name: 'Kapat', exact: true }).click();

  await navigate(page, `/hesaplar/${before.id}`);
  const row = page.locator('[data-tx-row]').filter({ hasText: description });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Gerçekleşmedi');
  await expect(row).toContainText('yetersiz bakiye');
  await expect(row).toContainText(formatAmount(amount));
});

test('transferModal_fromOverview_balanceDropsOnce', async ({ customer, admin }) => {
  const { page, api } = customer;
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = 3.21;
  const description = unique('e2e modal');
  await navigate(page, '/');
  await expect(page.getByRole('heading', { name: 'Özet', level: 1 })).toBeVisible();

  const confirm = await fillTransfer(page, before, target, amount, description, { via: 'page' });
  await confirm.getByRole('button', { name: 'Onayla ve gönder' }).click();

  const done = page.getByRole('dialog', { name: 'Transfer gönderildi' });
  await expect(done).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  // The modal's receipt names the recipient too.
  await expect(done.locator('dl > div').filter({ hasText: 'Alıcı' })).toContainText(`•••• ${target.slice(-4)}`);
  await done.getByRole('button', { name: 'Kapat', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('button', { name: 'Para gönder' })).toBeFocused();

  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance - amount, 2);
  const rows = (await api.history(before.id)).items.filter((t) => t.description === description);
  expect(rows).toHaveLength(1);
});

test('transferModal_fromAccountDetail_preselectsSource_balanceDropsOnce', async ({ customer, admin }) => {
  const { page, api } = customer;
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = 4.56;
  const description = unique('e2e detail modal');
  await navigate(page, `/hesaplar/${before.id}`);
  await expect(page.getByRole('heading', { name: before.name, level: 1 })).toBeVisible();

  const confirm = await fillTransfer(page, null, target, amount, description, { via: 'page' });
  await expect(confirm).toContainText(`•••• ${before.accountNumber.slice(-4)}`);
  await confirm.getByRole('button', { name: 'Onayla ve gönder' }).click();

  const done = page.getByRole('dialog', { name: 'Transfer gönderildi' });
  await expect(done).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The page behind refreshed its balance and history.
  await expect(page.locator('[data-tx-row]').filter({ hasText: description })).toHaveCount(1);

  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance - amount, 2);
  const rows = (await api.history(before.id)).items.filter((t) => t.description === description);
  expect(rows).toHaveLength(1);
});

test('transfer_receipt_showsRecipientAndNewBalance', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const target = await recipientNumber(admin);
  const before = mainTry(await api.myAccounts());
  const amount = 2.5;
  const description = unique('e2e receipt');

  const dialog = await fillTransfer(page, before, target, amount, description);
  await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();
  const done = page.getByRole('dialog', { name: 'Transfer gönderildi' });
  await expect(done).toBeVisible();

  // The receipt names the recipient (masked) and shows the balance the server reports afterwards.
  const after = await api.account(before.id);
  const row = (label: string) => done.locator('dl > div').filter({ has: page.locator('dt', { hasText: label }) });
  await expect(row('Alıcı')).toContainText(`•••• ${target.slice(-4)}`);
  await expect(row('Alıcı')).toContainText('*');
  await expect(row('Gönderen')).toContainText(`•••• ${before.accountNumber.slice(-4)}`);
  await expect(row('Açıklama')).toContainText(description);
  await expect(row('Yeni bakiye')).toContainText(formatAmount(after.balance));
  await expect(row('Tarih')).toContainText('TSİ');

  // Opening "Para gönder" again starts a fresh form.
  await done.getByRole('button', { name: 'Kapat', exact: true }).click();
  const fresh = await openSendMoney(page);
  await expect(fresh.getByLabel('Tutar', { exact: true })).toHaveValue('');
  await expect(fresh.getByLabel('Alıcı hesap numarası')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
