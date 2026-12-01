import { Api, DEMO_PASSWORD, demo, expect, formatAmount, login, test } from './support';

test('login_demoCustomer_seesOverviewMatchingApi', async ({ page, apiRequest }) => {
  const api = new Api(apiRequest, page);
  await login(page, demo(1), DEMO_PASSWORD);

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Özet', level: 1 })).toBeVisible();
  const accounts = await api.myAccounts();
  expect(accounts.length).toBeGreaterThan(0);

  const list = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Hesaplarım', level: 2 }) });
  for (const account of accounts) {
    const row = list.getByRole('listitem').filter({ has: page.getByRole('link', { name: account.name }) });
    await expect(row).toContainText(formatAmount(account.balance));
    await expect(row).toContainText(account.accountNumber.slice(-4));
  }
  const active = accounts.filter((a) => a.status === 'Active').length;
  await expect(page.getByText(`${active} aktif hesap`, { exact: false }).first()).toBeVisible();
});
