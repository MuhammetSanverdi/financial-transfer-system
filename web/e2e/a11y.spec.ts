import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, navigate, openApp, test } from './support';

async function seriousViolations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.map((n) => n.target.join(' ')) }));
}

test('a11y_axe_login_overview_transfer', async ({ page, customer }) => {
  await openApp(page, '/giris');
  await expect(page.getByRole('heading', { name: 'Giriş yapın' })).toBeVisible();
  expect(await seriousViolations(page), 'login').toEqual([]);

  await navigate(customer.page, '/');
  await expect(customer.page.getByRole('heading', { name: 'Hesaplarım', level: 2 })).toBeVisible();
  await expect(customer.page.getByRole('status', { name: 'Yükleniyor' })).toHaveCount(0);
  expect(await seriousViolations(customer.page), 'overview').toEqual([]);

  await navigate(customer.page, '/transfer');
  await expect(customer.page.getByRole('button', { name: 'Devam et' })).toBeVisible();
  expect(await seriousViolations(customer.page), 'transfer').toEqual([]);
});
