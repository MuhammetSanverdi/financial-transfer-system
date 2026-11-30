import { useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/errors';
import { useOpenAccount } from '../../api/queries';
import { currencyLabels, type Currency } from '../../lib/labels';
import { maskAccountNumber } from '../../lib/accountNumber';
import { Dialog } from '../../ui/Dialog';
import { Field } from '../../ui/Field';
import { Select, type SelectOption } from '../../ui/Select';
import { useToast } from '../../ui/Toast';
import styles from './OpenAccountDialog.module.css';

const NAME_MAX = 100;
const NAME_ERROR = `Hesap adı 1–${NAME_MAX} karakter olmalı.`;

const currencyOptions: SelectOption[] = [
  { value: 'TRY', label: 'Türk lirası', meta: currencyLabels.TRY },
  { value: 'USD', label: 'ABD doları', meta: currencyLabels.USD },
  { value: 'EUR', label: 'Euro', meta: currencyLabels.EUR },
];

// customerId: an admin opening an account for that customer.
type Props = { open: boolean; onClose: () => void; customerId?: string };

export function OpenAccountDialog({ open, onClose, customerId }: Props) {
  // Remounted per opening so every opening starts with an empty form.
  return open ? <OpenAccountForm onClose={onClose} customerId={customerId} /> : null;
}

function OpenAccountForm({ onClose, customerId }: { onClose: () => void; customerId?: string }) {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<Currency>('TRY');
  const [nameError, setNameError] = useState<string | null>(null);
  const openAccount = useOpenAccount(customerId);
  const toast = useToast();
  // Enter and a click in the same tick must not send twice; isPending updates only on the next render.
  const sending = useRef(false);

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (sending.current) return;
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > NAME_MAX) {
      setNameError(NAME_ERROR);
      return;
    }
    setNameError(null);
    sending.current = true;
    openAccount.mutate(
      { name: trimmed, currency },
      {
        onSuccess: (account) => {
          toast.success('Hesap açıldı', { detail: `${account.name} · ${maskAccountNumber(account.accountNumber)}` });
          onClose();
        },
        onError: (error) => {
          if (error instanceof ApiError && error.status === 400 && error.errors) {
            if (Object.keys(error.errors).some((k) => k.toLowerCase() === 'name')) {
              setNameError(NAME_ERROR);
              return;
            }
          }
          toast.error('Hesap açılamadı', { detail: error instanceof ApiError ? error.title : undefined });
        },
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  }

  return (
    <Dialog
      open
      title="Hesap aç"
      description="Yeni hesap sıfır bakiyeyle açılır."
      confirmLabel="Hesap aç"
      initialFocus="content"
      busy={openAccount.isPending}
      onConfirm={() => submit()}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        <Field
          label="Hesap adı"
          value={name}
          onChange={(v) => {
            setName(v);
            if (nameError) setNameError(null);
          }}
          error={nameError}
          maxLength={NAME_MAX}
          autoComplete="off"
          placeholder="ör. Vadesiz TL"
        />
        <Select
          label="Para birimi"
          value={currency}
          onChange={(v) => setCurrency(v as Currency)}
          options={currencyOptions}
        />
      </form>
    </Dialog>
  );
}
