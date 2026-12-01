import { changePassword, demo, expect, fillTransfer, login, mainTry, navigate, test, unique, type Account } from './support';

test('admin_createsCustomer_customerMustChangePassword', async ({ admin, browser }, testInfo) => {
  const { page } = admin;
  const stamp = Date.now().toString();
  // 11 digits, unique per millisecond: "1" + the last 10 digits of the timestamp.
  const identityNumber = `1${stamp.slice(-10)}`;
  const email = `e2e.${stamp}@example.com`;
  const temporary = 'Gecici123!';
  const chosen = 'Yeni1234!';

  await navigate(page, '/yonetim/musteriler');
  await page.getByRole('button', { name: 'Yeni müşteri' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Yeni müşteri' });
  await dialog.getByLabel('Ad', { exact: true }).fill('Deneme');
  await dialog.getByLabel('Soyad').fill('Kullanıcı');
  await dialog.getByLabel('Kimlik numarası').fill(identityNumber);
  await dialog.getByLabel('E-posta').fill(email);
  await dialog.getByLabel('Telefon').fill(`+90555${stamp.slice(-7)}`);
  await dialog.getByLabel('Geçici şifre').fill(temporary);
  await dialog.getByRole('button', { name: 'Müşteri oluştur' }).click();
  await expect(page.getByText('Müşteri oluşturuldu')).toBeVisible();
  await expect(dialog).toBeHidden();

  // The new customer signs in with the temporary password and is held on the password screen.
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  try {
    const own = await context.newPage();
    await login(own, email, temporary);
    await expect(own).toHaveURL(/\/sifre-degistir/);
    await expect(own.getByText('Devam etmeden önce size verilen geçici şifreyi değiştirin.')).toBeVisible();
    await expect(own.getByRole('navigation', { name: 'Ana gezinme' })).toHaveCount(0);

    await changePassword(own, temporary, chosen);
    await expect(own).toHaveURL(/\/$/);
    await expect(own.getByRole('heading', { name: 'Özet', level: 1 })).toBeVisible();
    await expect(own.getByRole('navigation', { name: 'Ana gezinme' })).toBeVisible();
  } finally {
    await context.close();
  }
});

test('admin_passivatesAccount_transferToItFails', async ({ admin, customer }) => {
  // Arrange: a fresh account for demo4, so the demo data's own accounts stay active.
  const owner = await admin.api.customerByEmail(demo(4));
  const created = await admin.api.post<Account>(`/api/customers/${owner.id}/accounts`, { name: unique('E2E pasif'), currency: 'TRY' });
  const last4 = created.accountNumber.slice(-4);

  await navigate(admin.page, `/yonetim/musteriler/${owner.id}`);
  await admin.page.getByRole('button', { name: `Pasif yap, •••• ${last4}` }).click();
  const confirm = admin.page.getByRole('dialog').or(admin.page.getByRole('alertdialog'));
  await confirm.getByRole('button', { name: 'Pasif yap' }).click();
  await expect(admin.page.getByText('Hesap pasif yapıldı')).toBeVisible();
  await expect(admin.page.getByRole('button', { name: `Aktif yap, •••• ${last4}` })).toBeVisible();
  expect((await admin.api.account(created.id)).status).toBe('Passive');

  // The customer is warned by the lookup, may still send, and the server records a failure.
  const { page, api } = customer;
  await navigate(page, '/');
  const before = mainTry(await api.myAccounts());
  const description = unique('e2e passive');
  const dialog = await fillTransfer(page, before, created.accountNumber, 5, description, {
    checkForm: (form) => expect(form.getByText('Alıcı hesap pasif; transfer gerçekleşmeyebilir.')).toBeVisible(),
  });
  await dialog.getByRole('button', { name: 'Onayla ve gönder' }).click();

  const failed = page.getByRole('dialog', { name: 'Transfer gerçekleşmedi' });
  await expect(failed).toBeVisible();
  await expect(failed.getByText('Gerçekleşmedi · hesap pasif')).toBeVisible();
  await failed.getByRole('button', { name: 'Kapat', exact: true }).click();
  expect((await api.account(before.id)).balance).toBeCloseTo(before.balance, 2);
  const rows = (await api.history(before.id)).items.filter((t) => t.description === description);
  expect(rows).toHaveLength(1);
  expect(rows[0].failureReason).toBe('AccountPassive');
});
