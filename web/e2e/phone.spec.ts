import { DEMO_PASSWORD, demo, expect, login, navigate, test } from './support';

test('phone390_navigatesViaMenu', async ({ page }) => {
  await login(page, demo(3), DEMO_PASSWORD);
  await expect(page.getByRole('heading', { name: 'Özet', level: 1 })).toBeVisible();

  // At 390 px the side menu is hidden; a bottom tab bar navigates instead.
  await expect(page.getByRole('navigation', { name: 'Ana gezinme' })).toBeHidden();
  const tabs = page.getByRole('navigation', { name: 'Sekmeler' });
  await expect(tabs).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Özet' })).toHaveAttribute('aria-current', 'page');

  await tabs.getByRole('link', { name: 'Raporlar' }).click();
  await expect(page).toHaveURL(/\/raporlar$/);
  await expect(page.getByRole('heading', { name: 'Raporlar', level: 1 })).toBeFocused();
  await expect(tabs.getByRole('link', { name: 'Raporlar' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('banner')).toContainText('Raporlar');

  // "Gönder" is an action, not a page: it opens the transfer sheet over the current page.
  const sendTab = tabs.getByRole('button', { name: 'Para gönder' });
  await expect(sendTab).toHaveText('Gönder');
  await expect(sendTab).not.toHaveAttribute('aria-current');
  await sendTab.click();
  const transfer = page.getByRole('dialog', { name: 'Para gönder' });
  await expect(transfer.getByLabel('Alıcı hesap numarası')).toBeVisible();
  await expect(page).toHaveURL(/\/raporlar$/);
  await page.keyboard.press('Escape');
  await expect(transfer).toBeHidden();
  await expect(sendTab).toBeFocused();

  // An account detail keeps the Hesaplar tab selected.
  await tabs.getByRole('link', { name: 'Hesaplar' }).click();
  await expect(page).toHaveURL(/\/hesaplar$/);
  await page.getByRole('main').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/hesaplar\/[^/]+$/);
  await expect(tabs.getByRole('link', { name: 'Hesaplar' })).toHaveAttribute('aria-current', 'page');

  // "Menü" opens a sheet with the remaining pages; Escape closes it and focus returns to the tab.
  const menuTab = tabs.getByRole('button', { name: 'Menü' });
  const sheet = page.getByRole('dialog', { name: 'Menü' });
  await menuTab.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(menuTab).toBeFocused();

  await menuTab.click();
  await sheet.getByRole('link', { name: 'Toplu transfer' }).click();
  await expect(page).toHaveURL(/\/toplu-transfer$/);
  await expect(page.getByRole('heading', { name: 'Toplu transfer', level: 1 })).toBeVisible();
  await expect(sheet).toBeHidden();

  // No horizontal page scroll at phone width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  // Çıkış lives in the sheet on a phone.
  await menuTab.click();
  await sheet.getByRole('button', { name: 'Çıkış' }).click();
  await expect(page).toHaveURL(/\/giris$/);
  await expect(tabs).toHaveCount(0);
});

test('phone390_sheets_sendMoneyAndDatePicker', async ({ page }) => {
  await login(page, demo(3), DEMO_PASSWORD);
  await expect(page.getByRole('heading', { name: 'Özet', level: 1 })).toBeVisible();

  // "Para gönder" opens the transfer form as a bottom sheet; Escape closes it.
  const send = page.getByRole('main').getByRole('button', { name: 'Para gönder' });
  await send.click();
  const transfer = page.getByRole('dialog', { name: 'Para gönder' });
  await expect(transfer).toHaveAttribute('aria-modal', 'true');
  await expect(transfer.getByRole('combobox', { name: 'Gönderen hesap' })).toBeFocused();
  await expect(transfer.getByLabel('Alıcı hesap numarası')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(transfer).toBeHidden();
  await expect(send).toBeFocused();

  await navigate(page, '/raporlar?r=ozel&from=2026-10-01&to=2026-10-31');

  const from = page.getByRole('button', { name: /Başlangıç/ });
  await from.click();
  const sheet = page.getByRole('dialog', { name: 'Başlangıç' });
  await expect(sheet).toHaveAttribute('aria-modal', 'true');
  await expect(sheet.getByRole('grid', { name: 'Ekim 2026' })).toBeVisible();
  await sheet.getByRole('gridcell', { name: '5 Ekim 2026 Pazartesi' }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/from=2026-10-05/);
  await expect(from).toContainText('05.10.2026');
});
