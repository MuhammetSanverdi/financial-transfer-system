import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

type HarnessProps = {
  initialFocus?: 'cancel' | 'confirm';
  role?: 'dialog' | 'alertdialog';
  busy?: boolean;
  onConfirm?: () => void;
};

function Harness({ initialFocus, role, busy = false, onConfirm = vi.fn() }: HarnessProps) {
  const [open, setOpen] = useState(false);
  return (
    <main>
      <button type="button" onClick={() => setOpen(true)}>
        Gönder
      </button>
      <Dialog
        open={open}
        title="Transferi onaylayın"
        description="Onayladıktan sonra işlem geri alınamaz."
        confirmLabel="Onayla ve gönder"
        initialFocus={initialFocus}
        role={role}
        busy={busy}
        onConfirm={onConfirm}
        onClose={() => setOpen(false)}
      />
    </main>
  );
}

describe('Dialog', () => {
  it('Dialog_Escape_ClosesAndRestoresFocus', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness role="alertdialog" />);
    const opener = screen.getByRole('button', { name: 'Gönder' });
    await user.click(opener);
    const dialog = screen.getByRole('alertdialog', { name: 'Transferi onaylayın' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Onayladıktan sonra işlem geri alınamaz.');
    expect(container).toHaveAttribute('inert');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(container).not.toHaveAttribute('inert');
    expect(opener).toHaveFocus();
  });

  it('Dialog_DefaultRole_IsDialog', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Gönder' }));
    expect(screen.getByRole('dialog', { name: 'Transferi onaylayın' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('Dialog_InitialFocusCancel', async () => {
    const user = userEvent.setup();
    render(<Harness initialFocus="cancel" />);
    await user.click(screen.getByRole('button', { name: 'Gönder' }));
    const dialog = screen.getByRole('dialog');
    const cancel = within(dialog).getByRole('button', { name: 'Vazgeç' });
    const confirm = within(dialog).getByRole('button', { name: 'Onayla ve gönder' });
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab(); // the trap wraps instead of leaving the dialog
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
  });

  it('Dialog_InitialFocusConfirm_ConfirmCallsHandler', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<Harness initialFocus="confirm" onConfirm={onConfirm} />);
    await user.click(screen.getByRole('button', { name: 'Gönder' }));
    const confirm = screen.getByRole('button', { name: 'Onayla ve gönder' });
    expect(confirm).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('Dialog_Busy_IgnoresEscapeAndDisablesActions', async () => {
    const user = userEvent.setup();
    render(<Harness busy />);
    await user.click(screen.getByRole('button', { name: 'Gönder' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Onayla ve gönder' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Dialog_BecomingBusy_KeepsFocusInsideTheDialog', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Harness initialFocus="confirm" />);
    await user.click(screen.getByRole('button', { name: 'Gönder' }));
    expect(screen.getByRole('button', { name: 'Onayla ve gönder' })).toHaveFocus();
    rerender(<Harness initialFocus="confirm" busy />);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveFocus();
    rerender(<Harness initialFocus="confirm" />);
    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toHaveFocus();
  });
});
