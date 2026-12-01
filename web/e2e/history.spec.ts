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
  const rows = page.locator('table tbody tr');
  await expect(rows).toHaveCount(PAGE_SIZE);
  await page.getByRole('button', { name: 'Daha fazla göster' }).click();
  await expect(rows).toHaveCount(Math.min(total, 2 * PAGE_SIZE));

  // Filter by type: URL carries it, every row is a deposit and the count matches the API.
  await page.getByRole('combobox', { name: 'Tür' }).click();
  await page.getByRole('option', { name: 'Para yatırma' }).click();
  await expect(page).toHaveURL(/type=Deposit/);
  const deposits = (await api.history(account.id, '&Type=Deposit')).items.length;
  await expect(rows).toHaveCount(Math.min(deposits, PAGE_SIZE));
  const titles = await rows.getByRole('link').allTextContents();
  expect(titles.every((t) => t === 'Para yatırma')).toBe(true);

  await page.getByRole('button', { name: 'Filtreleri temizle' }).click();
  await expect(page).not.toHaveURL(/type=/);
  // The unfiltered list comes back with the pages already loaded.
  await expect(rows).toHaveCount(Math.min(total, 2 * PAGE_SIZE));
});
