import { DEMO_PASSWORD, demo, expect, login, test } from './support';

test('phone390_navigatesViaMenu', async ({ page }) => {
  await login(page, demo(3), DEMO_PASSWORD);
  await expect(page.getByRole('heading', { name: 'Özet', level: 1 })).toBeVisible();

  // The side navigation is hidden at 390 px; the top bar's "Menü" opens the panel.
  await expect(page.getByRole('navigation', { name: 'Ana gezinme' })).toBeHidden();
  const menuButton = page.getByRole('button', { name: 'Menü' });
  const panel = page.getByRole('navigation', { name: 'Menü' });
  await expect(panel).toBeHidden();

  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  await panel.getByRole('link', { name: 'Transfer', exact: true }).click();
  await expect(page).toHaveURL(/\/transfer$/);
  await expect(page.getByRole('heading', { name: 'Transfer', level: 1 })).toBeVisible();
  await expect(panel).toBeHidden();

  await menuButton.click();
  await panel.getByRole('link', { name: 'Hesaplarım' }).click();
  await expect(page).toHaveURL(/\/hesaplar$/);
  await expect(panel).toBeHidden();

  // No horizontal page scroll at phone width.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
