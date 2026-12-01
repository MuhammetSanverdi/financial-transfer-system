import { demo, expect, mainTry, navigate, test } from './support';

const PAGE_SIZE = 25;

test('history_filterAndLoadMore', async ({ customer, admin }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const account = mainTry(await api.myAccounts());

  // Arrange: more rows than one page, so "Daha fazla göster" exists (admin deposits, 1,00 each).
  const owner = await admin.api.customerByEmail(demo(2));
  expect(owner.accounts.some((a) => a.id === account.id)).toBe(true);
  const existing = (await api.history(account.id)).items.length;
  for (let i = existing; i <= PAGE_SIZE; i++) {
    await admin.api.post('/api/transactions/deposits', { accountId: account.id, amount: 1, description: 'e2e top-up' }, crypto.randomUUID());
  }
  const total = (await api.history(account.id)).items.length;
  expect(total).toBeGreaterThan(PAGE_SIZE);

  await navigate(page, `/hesaplar/${account.id}`);
  const rows = page.locator('[data-tx-row]');
  await expect(rows).toHaveCount(PAGE_SIZE);
  await page.getByRole('button', { name: 'Daha fazla göster' }).click();
  await expect(rows).toHaveCount(Math.min(total, 2 * PAGE_SIZE));

  // Filter by type with the segment: URL carries it, every row is a deposit and the count matches the API.
  await page.getByRole('group', { name: 'İşlem türü' }).getByRole('button', { name: 'Yatırma' }).click();
  await expect(page).toHaveURL(/type=Deposit/);
  const deposits = (await api.history(account.id, '&Type=Deposit')).items.length;
  await expect(rows).toHaveCount(Math.min(deposits, PAGE_SIZE));
  const titles = await rows.getByRole('link').allTextContents();
  expect(titles.every((t) => t === 'Para yatırma')).toBe(true);

  await page.getByRole('group', { name: 'İşlem türü' }).getByRole('button', { name: 'Tümü' }).click();
  await expect(page).not.toHaveURL(/type=/);
  // The unfiltered list comes back with the pages already loaded.
  await expect(rows).toHaveCount(Math.min(total, 2 * PAGE_SIZE));
});

test('history_datePicker_keyboardAndToday', async ({ customer }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const account = mainTry(await api.myAccounts());
  await navigate(page, `/hesaplar/${account.id}`);

  // Keyboard: the calendar opens on today; ArrowLeft + Enter picks yesterday. At 1280 px the filters sit beside the list.
  const filters = page.getByRole('region', { name: 'Filtreler' });
  const from = filters.getByRole('button', { name: /Başlangıç/ });
  await from.click();
  const dialog = page.getByRole('dialog', { name: 'Başlangıç' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[aria-current="date"]')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  const picked = await page.evaluate(() => document.activeElement?.getAttribute('data-day') ?? '');
  expect(picked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`from=${picked}`));
  await expect(from).toBeFocused();
  const [y, m, d] = picked.split('-');
  await expect(from).toContainText(`${d}.${m}.${y}`);

  // "to" may start on "from"; "Bugün" picks today.
  await filters.getByRole('button', { name: /Bitiş/ }).click();
  const toDialog = page.getByRole('dialog', { name: 'Bitiş' });
  await expect(toDialog.locator(`[data-day="${picked}"]`)).not.toHaveAttribute('aria-disabled', 'true');
  await toDialog.getByRole('button', { name: 'Bugün' }).click();
  await expect(page).toHaveURL(/to=\d{4}-\d{2}-\d{2}/);

  // Escape closes without a change and returns focus.
  await from.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(from).toBeFocused();

  // Each active filter is a chip; "Tümünü temizle" drops them all.
  await expect(page.getByRole('group', { name: 'Etkin filtreler' })).toContainText(`Başlangıç: ${d}.${m}.${y}`);
  await page.getByRole('button', { name: 'Tümünü temizle' }).click();
  await expect(page).not.toHaveURL(/from=/);
});
