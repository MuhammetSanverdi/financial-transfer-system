import { useRef } from 'react';
import { ApiError } from '../../api/errors';
import { useSetAccountStatus, type Account } from '../../api/queries';
import { maskAccountNumber } from '../../lib/accountNumber';
import { Dialog } from '../../ui/Dialog';
import { useToast } from '../../ui/Toast';

type Props = { account: Account | null; onClose: () => void };

export function AccountStatusDialog({ account, onClose }: Props) {
  const setStatus = useSetAccountStatus();
  const toast = useToast();
  const sending = useRef(false);
  if (!account) return null;

  const toPassive = account.status === 'Active';
  const verb = toPassive ? 'pasif' : 'aktif';
  const masked = maskAccountNumber(account.accountNumber);

  function confirm() {
    if (!account || sending.current) return;
    sending.current = true;
    setStatus.mutate(
      { id: account.id, status: toPassive ? 'Passive' : 'Active' },
      {
        onSuccess: () => {
          toast.success(`Hesap ${verb} yapıldı`, { detail: masked });
          onClose();
        },
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) {
            toast.error('Kayıt başka biri tarafından değişti, yenileyin.');
            onClose();
          } else {
            toast.error('Hesap durumu değiştirilemedi', { detail: error instanceof ApiError ? error.title : undefined });
          }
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
      role="alertdialog"
      title={`${masked} numaralı hesabı ${verb} yap?`}
      description={toPassive ? 'Pasif hesaptan ve pasif hesaba para hareketi yapılamaz.' : 'Hesap yeniden para hareketlerine açılır.'}
      confirmLabel={toPassive ? 'Pasif yap' : 'Aktif yap'}
      variant={toPassive ? 'danger' : 'primary'}
      busy={setStatus.isPending}
      onConfirm={confirm}
      onClose={onClose}
    />
  );
}
