import { groupAccountNumber, maskAccountNumber } from '../../lib/accountNumber';
import { CopyButton } from '../../ui/CopyButton';
import styles from './AccountNumber.module.css';

type Props = {
  accountNumber: string;
  accountName: string;
  // Only on the owner's own account detail; everywhere else the number is masked.
  full?: boolean;
};

/** Account number (masked unless `full`) with a button that copies the full one. */
export function AccountNumber({ accountNumber, accountName, full = false }: Props) {
  return (
    <span className={styles.number}>
      <span className="num">{full ? groupAccountNumber(accountNumber) : maskAccountNumber(accountNumber)}</span>
      <CopyButton
        text={accountNumber}
        label={`${accountName} hesap numarasını kopyala`}
        title="Hesap numarasını kopyala"
        what="Hesap numarası"
      />
    </span>
  );
}
