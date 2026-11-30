import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { apiFetch } from '../../api/client';
import { ApiError } from '../../api/errors';
import { session } from '../../api/session';
import type { components } from '../../api/schema';
import { roleHome, safeNext } from '../../app/nextPath';
import { useSession } from '../../app/useSession';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { Panel } from '../../ui/Panel';
import { useToast } from '../../ui/Toast';
import page from '../../app/Page.module.css';
import styles from './ChangePasswordPage.module.css';

type LoginCommandResponse = components['schemas']['LoginCommandResponse'];
type FieldErrors = { current?: string; next?: string; repeat?: string };

const MIN_LENGTH = 8;

// Only length and match are checked here; the server owns the full password rules.
function validate(current: string, next: string, repeat: string): FieldErrors {
  return {
    current: current ? undefined : 'Mevcut şifrenizi girin.',
    next: next.length >= MIN_LENGTH ? undefined : `Yeni şifre en az ${MIN_LENGTH} karakter olmalı.`,
    repeat: repeat === next ? undefined : 'Şifreler eşleşmiyor.',
  };
}

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();
  const { mustChangePassword } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errors = validate(current, next, repeat);
    setFieldErrors(errors);
    setFormError(null);
    if (errors.current || errors.next || errors.repeat) return;

    setBusy(true);
    try {
      const { data } = await apiFetch<LoginCommandResponse>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      session.setSession(data);
      toast.success('Şifreniz değiştirildi.');
      await navigate(safeNext(params.get('next')) ?? roleHome(data.user.role), { replace: true });
    } catch (error) {
      const fromServer = error instanceof ApiError && error.status === 400 ? error.errors : undefined;
      if (fromServer?.currentPassword || fromServer?.newPassword) {
        setFieldErrors({ current: fromServer.currentPassword?.[0], next: fromServer.newPassword?.join(' ') });
      } else if (error instanceof ApiError && error.status === 429) {
        setFormError('Çok fazla deneme. Biraz sonra tekrar deneyin.');
      } else {
        setFormError(error instanceof ApiError ? error.title : 'Beklenmeyen bir hata oluştu.');
      }
      setBusy(false);
    }
  }

  return (
    <div className={page.page}>
      <div className={page.head}>
        <h1 className={page.title}>Şifre değiştir</h1>
        <p className={page.sub}>
          {mustChangePassword
            ? 'Devam etmeden önce size verilen geçici şifreyi değiştirin.'
            : 'Değişiklikten sonra diğer oturumlarınız kapanır.'}
        </p>
      </div>
      <Panel>
        <form className={styles.form} onSubmit={(e) => void onSubmit(e)} noValidate>
          {formError ? (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          ) : null}
          <Field
            label="Mevcut şifre"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={setCurrent}
            error={fieldErrors.current}
          />
          <Field
            label="Yeni şifre"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={setNext}
            error={fieldErrors.next}
            hint="En az 8 karakter; büyük harf, küçük harf, rakam ve sembol içermeli."
          />
          <Field
            label="Yeni şifre (tekrar)"
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={setRepeat}
            error={fieldErrors.repeat}
          />
          <div className={styles.actions}>
            <Button type="submit" variant="primary" busy={busy}>
              Şifreyi değiştir
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
