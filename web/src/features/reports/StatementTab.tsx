import { Link } from 'react-router';
import { useStatement, type ReportRange } from '../../api/queries';
import { formatDateTime } from '../../lib/dates';
import { transferDirectionLabels, transactionTypeLabels } from '../../lib/labels';
import { useReturnState } from '../history/returnTo';
import { EmptyState } from '../../ui/EmptyState';
import { Money } from '../../ui/Money';
import { Panel } from '../../ui/Panel';
import { Refreshing } from '../../ui/Skeleton';
import { LoadError } from '../accounts/states';
import { StatementSkeleton } from './ReportSkeletons';
import styles from './Reports.module.css';

type Props = { accountId: string; range: ReportRange };

export function StatementTab({ accountId, range }: Props) {
  const statement = useStatement(accountId, range);
  const returnState = useReturnState();

  if (accountId === '') return <Panel><EmptyState title="Hesap seçin." description="Ekstre tek bir hesap için hazırlanır." /></Panel>;
  if (statement.isPending) return <StatementSkeleton />;
  if (statement.isError) return <Panel><LoadError error={statement.error} onRetry={() => statement.refetch()} title="Ekstre yüklenemedi." /></Panel>;

  const s = statement.data;
  const figures: [string, number, 'Credit' | 'Debit' | undefined][] = [
    ['Açılış bakiyesi', s.openingBalance, undefined],
    ['Toplam giren', s.totalIn, s.totalIn === 0 ? undefined : 'Credit'],
    ['Toplam çıkan', s.totalOut, s.totalOut === 0 ? undefined : 'Debit'],
    ['Kapanış bakiyesi', s.closingBalance, undefined],
  ];

  return (
    <Refreshing active={statement.isPlaceholderData} resultKey={JSON.stringify([accountId, range])} className={styles.panel}>
      <section className={styles.stats} aria-label="Ekstre özeti">
        {figures.map(([label, amount, direction]) => (
          <div key={label} className={styles.stat}>
            <div className={styles.statLabel}>{label}</div>
            <Money amount={amount} currency={s.currency} direction={direction} ink className={styles.statValue} />
          </div>
        ))}
      </section>
      <Panel title="Hareketler" padded={false}>
        {s.lines.length === 0 ? (
          <EmptyState title="Bu aralıkta hareket yok." description="Açılış ve kapanış bakiyesi aynıdır." />
        ) : (
          <div className={styles.scroll}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>Hesap hareketleri</caption>
              <thead>
                <tr>
                  <th scope="col">Tarih (TSİ)</th>
                  <th scope="col">İşlem</th>
                  <th scope="col" className={styles.right}>Tutar</th>
                  <th scope="col" className={styles.right}>İşlem sonrası bakiye</th>
                </tr>
              </thead>
              <tbody>
                {s.lines.map((l) => (
                  <tr key={`${l.transactionNumber}-${l.createdAt}-${l.direction}`}>
                    <td className={`${styles.sub} num`}>{formatDateTime(l.createdAt)}</td>
                    <td>
                      <Link to={`/islemler/${l.transactionNumber}`} state={returnState} className={styles.strong}>
                        {l.type === 'Transfer' ? transferDirectionLabels[l.direction] : transactionTypeLabels[l.type]}
                      </Link>
                      {l.description ? <div className={styles.sub}>{l.description}</div> : null}
                    </td>
                    <td className={styles.right}>
                      <Money amount={l.amount} currency={s.currency} direction={l.direction} />
                    </td>
                    <td className={styles.right}>
                      <Money amount={l.balanceAfter} currency={s.currency} muted />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </Refreshing>
  );
}
