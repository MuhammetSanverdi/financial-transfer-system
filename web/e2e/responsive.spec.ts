import type { Page } from '@playwright/test';
import { expect, mainTry, navigate, test } from './support';

const WIDTHS = [360, 768, 1024, 1440];

// The page itself never scrolls sideways; wide content (tables, card rows) scrolls inside its own box.
async function expectNoPageOverflow(page: Page, label: string) {
  await expect(page.getByRole('status', { name: 'Yükleniyor' })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, label).toBeLessThanOrEqual(0);
}

test('responsive_noHorizontalOverflow_customerScreens', async ({ customer }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const account = mainTry(await api.myAccounts());
  const [latest] = (await api.history(account.id)).items;
  expect(latest).toBeDefined();

  try {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await navigate(page, '/');
      await expect(page.getByRole('heading', { name: 'Hesaplarım', level: 2 })).toBeVisible();
      await expectNoPageOverflow(page, `overview ${width}`);

      await navigate(page, `/hesaplar/${account.id}`);
      await expect(page.locator('[data-tx-row]').first()).toBeVisible();
      await expectNoPageOverflow(page, `account ${width}`);

      await navigate(page, `/islemler/${latest.transactionNumber}`);
      await expect(page.getByRole('article')).toBeVisible();
      await expectNoPageOverflow(page, `receipt ${width}`);
    }
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});

test('responsive_noHorizontalOverflow_adminTransactions', async ({ admin }) => {
  const { page } = admin;
  try {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await navigate(page, '/yonetim/islemler');
      await expect(page.getByRole('heading', { name: 'İşlemler', level: 1 })).toBeVisible();
      await expect(page.getByText(/\d+ gösteriliyor/)).toBeVisible();
      await expectNoPageOverflow(page, `admin transactions ${width}`);
    }
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
  }
});
