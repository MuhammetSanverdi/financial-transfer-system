import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { apiFetch } from '../../api/client';
import { ApiError, errorText } from '../../api/errors';
import { session } from '../../api/session';
import type { components } from '../../api/schema';
import { roleHome, safeNext } from '../../app/nextPath';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { BrandLogo } from '../../ui/BrandLogo';
import { IconLock } from '../../ui/icons';
import styles from './AuthCard.module.css';

type LoginCommandResponse = components['schemas']['LoginCommandResponse'];
type FieldErrors = { email?: string; password?: string };

function messageFor(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return 'E-posta veya şifre hatalı.';
  if (error instanceof ApiError && error.status === 429) return 'Çok fazla deneme. Biraz sonra tekrar deneyin.';
  return errorText(error);
}

// The API's field messages are English: known ones get Turkish text, anything else a per-field fallback.
function emailMessage(text: string): string {
  if (text === 'Email is required.') return 'E-posta adresinizi girin.';
  if (text === 'Email is not a valid email address.') return 'Geçerli bir e-posta adresi girin.';
  return 'E-posta adresini kontrol edin.';
}

function passwordMessage(text: string): string {
  return text === 'Password is required.' ? 'Şifrenizi girin.' : 'Şifreyi kontrol edin.';
}

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errors: FieldErrors = {
      email: email.trim() ? undefined : 'E-posta adresinizi girin.',
      password: password ? undefined : 'Şifrenizi girin.',
    };
    setFieldErrors(errors);
    setFormError(null);
    if (errors.email || errors.password) return;

    setBusy(true);
    try {
      const { data } = await apiFetch<LoginCommandResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      // Nothing cached for a previous user may leak into this session.
      queryClient.clear();
      session.setSession(data);
      const next = safeNext(params.get('next'));
      if (data.mustChangePassword) {
        await navigate(next ? `/sifre-degistir?next=${encodeURIComponent(next)}` : '/sifre-degistir', { replace: true });
      } else {
        await navigate(next ?? roleHome(data.user.role), { replace: true });
      }
    } catch (error) {
      const fromServer = error instanceof ApiError && error.status === 400 ? error.errors : undefined;
      if (fromServer?.email || fromServer?.password) {
        setFieldErrors({
          email: fromServer.email?.[0] && emailMessage(fromServer.email[0]),
          password: fromServer.password?.[0] && passwordMessage(fromServer.password[0]),
        });
      } else {
        setFormError(messageFor(error));
      }
      setBusy(false);
    }
  }

  return (
    <div className={styles.screen}>
      <form className={styles.card} onSubmit={(e) => void onSubmit(e)} noValidate>
        <div>
          <div className={styles.brand}>
            <BrandLogo large />
            FinancialTransfer
          </div>
          <h1 className={styles.title}>Giriş yapın</h1>
          <p className={styles.sub}>Hesaplarınıza ve işlemlerinize erişmek için.</p>
        </div>
        {formError ? (
          <p className={styles.formError} role="alert">
            {formError}
          </p>
        ) : null}
        <Field
          label="E-posta"
          type="email"
          autoComplete="username"
          value={email}
          onChange={setEmail}
          error={fieldErrors.email}
        />
        <Field
          label="Şifre"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
        />
        <Button type="submit" variant="primary" size="lg" busy={busy} className={styles.submit}>
          Giriş yap
        </Button>
        <p className={styles.note}>
          <IconLock size={15} />
          5 hatalı denemeden sonra hesap 15 dakika kilitlenir.
        </p>
      </form>
    </div>
  );
}
