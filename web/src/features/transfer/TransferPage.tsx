import { useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { Panel } from '../../ui/Panel';
import { SourceStates, useSourceAccounts } from './sourceAccounts';
import { TransferFlow } from './TransferFlow';
import { useTransferIntent } from './useTransferIntent';
import page from '../../app/Page.module.css';
import styles from './Transfer.module.css';

export function TransferPage() {
  const { accounts, active } = useSourceAccounts();
  const [params] = useSearchParams();
  const location = useLocation();
  const intent = useTransferIntent();

  // Opening Transfer again (menu, tab bar) after a definitive outcome starts a fresh form, which is a new intent.
  // Anything else keeps the form and its key: an unknown outcome must be resent under the same key.
  const [seenKey, setSeenKey] = useState(location.key);
  const [formKey, setFormKey] = useState(0);
  if (seenKey !== location.key) {
    setSeenKey(location.key);
    if (intent.state === 'succeeded' || intent.state === 'failed') {
      intent.reset();
      intent.setErrors({});
      setFormKey((k) => k + 1);
    }
  }

  return (
    <div className={page.page}>
      <div className={page.head}>
        <h1 className={page.title}>Transfer</h1>
        <p className={page.sub}>Kendi hesabınızdan başka bir hesaba, aynı para biriminde.</p>
      </div>
      {/* Gated on data, not on status: a failed background refetch keeps the data, and must not
          unmount the form together with an intent whose outcome may still be unknown. */}
      {accounts.data !== undefined && active.length > 0 ? (
        <TransferFlow
          key={formKey}
          accounts={active}
          initialSourceId={params.get('from')}
          intent={intent}
          refreshFailed={accounts.isError}
        />
      ) : (
        <Panel className={styles.formPanel}>
          <SourceStates accounts={accounts} hasActive={active.length > 0} />
        </Panel>
      )}
    </div>
  );
}
