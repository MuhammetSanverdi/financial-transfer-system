import { createContext, useContext, useState, type ReactNode } from 'react';
import { CashDialog, type CashPreset } from './CashDialog';

type Context = { open: (preset?: CashPreset) => void };

const CashDeskContext = createContext<Context | null>(null);

/**
 * The customer's "Para yatır / çek" dialog for the whole shell. Mounted on first use and kept mounted,
 * so closing or navigating never drops an intent whose outcome is unknown (and its idempotency key).
 */
export function CashDeskProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [used, setUsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<CashPreset | null>(null);

  function openDesk(next: CashPreset = {}) {
    if (!enabled) return;
    setUsed(true);
    // A new object each time, so the dialog applies it once per opening.
    setPreset({ ...next });
    setOpen(true);
  }

  return (
    <CashDeskContext value={{ open: openDesk }}>
      {children}
      {enabled && used ? <CashDialog variant="customer" open={open} preset={preset} onClose={() => setOpen(false)} /> : null}
    </CashDeskContext>
  );
}

/** Opens the customer's cash dialog, optionally with an account and mode preselected. */
export function useCashDesk() {
  const context = useContext(CashDeskContext);
  if (!context) throw new Error('useCashDesk needs a CashDeskProvider (Shell).');
  return { openCash: context.open };
}
