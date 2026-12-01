import { expect, mainTry, navigate, test, typed, unique } from './support';

test('cash_customerDepositsThenWithdraws_fromAccountPage_balanceFollows', async ({ customer }) => {
  const { page, api } = customer;
  await navigate(page, '/');
  const before = mainTry(await api.myAccounts());
  await navigate(page, `/hesaplar/${before.id}`);

  async function cash(action: 'Para yatır' | 'Para çek', amount: number, description: string) {
    await page.getByRole('main').getByRole('button', { name: action, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Para yatır / çek' });
    await expect(dialog).toBeVisible();
    // Opened from the account page: that account and the mode are preselected.
    await expect(dialog.getByRole('button', { name: action, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('combobox', { name: 'Hesap' })).toContainText(before.name);
    await expect(dialog.getByRole('combobox', { name: 'Müşteri' })).toHaveCount(0);
    await dialog.getByLabel('Tutar', { exact: true }).fill(typed(amount));
    await dialog.getByLabel('Açıklama (isteğe bağlı)').fill(description);
    await dialog.getByRole('button', { name: 'Devam et' }).click();
    const confirm = page.getByRole('alertdialog', { name: action === 'Para yatır' ? 'Para yatırmayı onaylayın' : 'Para çekmeyi onaylayın' });
    await confirm.getByRole('button', { name: 'Onayla ve gönder' }).click();
    const done = page.getByRole('alertdialog', { name: action === 'Para yatır' ? 'Para yatırıldı' : 'Para çekildi' });
    await expect(done).toContainText('Yeni bakiye');
    await done.getByRole('button', { name: 'Kapat' }).click();
    await expect(done).toBeHidden();
  }

  const deposit = 40.25;
  const withdrawal = 15.5;
  const tag = unique('e2e cash');
  await cash('Para yatır', deposit, `${tag} in`);
  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance + deposit, 2);
  await cash('Para çek', withdrawal, `${tag} out`);
  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance + deposit - withdrawal, 2);

  const rows = (await api.history(before.id)).items.filter((t) => t.description?.startsWith(tag));
  expect(rows).toHaveLength(2);
  expect(rows.every((t) => t.status === 'Completed')).toBe(true);
});
