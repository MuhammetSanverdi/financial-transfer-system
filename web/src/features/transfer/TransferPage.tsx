import { useSearchParams } from 'react-router';
import { Panel } from '../../ui/Panel';
import { SourceStates, useSourceAccounts } from './sourceAccounts';
import { TransferFlow } from './TransferFlow';
import { useTransferIntent } from './useTransferIntent';
import page from '../../app/Page.module.css';
import styles from './Transfer.module.css';

export function TransferPage() {
  const { accounts, active } = useSourceAccounts();
  const [params] = useSearchParams();
  const intent = useTransferIntent();

  return (
    <div className={page.page}>
      <div className={page.head}>
        <h1 className={page.title}>Transfer</h1>
        <p className={page.sub}>Kendi hesabınızdan başka bir hesaba, aynı para biriminde.</p>
      </div>
      {/* Gated on data, not on status: a failed background refetch keeps the data, and must not
          unmount the form together with an intent whose outcome may still be unknown. */}
      {accounts.data !== undefined && active.length > 0 ? (
        <TransferFlow accounts={active} initialSourceId={params.get('from')} intent={intent} refreshFailed={accounts.isError} />
      ) : (
        <Panel className={styles.formPanel}>
          <SourceStates accounts={accounts} hasActive={active.length > 0} />
        </Panel>
      )}
    </div>
  );
}
