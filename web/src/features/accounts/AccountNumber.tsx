import { maskAccountNumber } from '../../lib/accountNumber';
import { IconCopy } from '../../ui/icons';
import { useToast } from '../../ui/Toast';
import styles from './AccountNumber.module.css';

type Props = { accountNumber: string; accountName: string };

/** Masked number with a button that copies the full one. */
export function AccountNumber({ accountNumber, accountName }: Props) {
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success('Hesap numarası kopyalandı');
    } catch {
      toast.error('Hesap numarası kopyalanamadı');
    }
  }

  return (
    <span className={styles.number}>
      <span className="num">{maskAccountNumber(accountNumber)}</span>
      <button
        type="button"
        className={styles.copy}
        aria-label={`${accountName} hesap numarasını kopyala`}
        title="Hesap numarasını kopyala"
        onClick={copy}
      >
        <IconCopy />
      </button>
    </span>
  );
}
