import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider, useToast } from './Toast';

function Trigger() {
  const toast = useToast();
  return (
    <>
      <button type="button" onClick={() => toast.success('Transfer gönderildi')}>
        ok
      </button>
      <button type="button" onClick={() => toast.error('Transfer gönderilemedi', { detail: 'Bağlantı koptu.' })}>
        fail
      </button>
    </>
  );
}

function renderToasts() {
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );
}

describe('Toast', () => {
  afterEach(() => vi.useRealTimers());

  it('Toast_SuccessExpiresAfterFourSeconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderToasts();
    await user.click(screen.getByRole('button', { name: 'ok' }));
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('Transfer gönderildi');
    act(() => {
      vi.advanceTimersByTime(3900);
    });
    expect(region).toHaveTextContent('Transfer gönderildi');
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(region).not.toHaveTextContent('Transfer gönderildi');
  });

  it('Toast_ErrorStaysUntilClosed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderToasts();
    await user.click(screen.getByRole('button', { name: 'fail' }));
    const region = screen.getByRole('alert');
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(region).toHaveTextContent('Transfer gönderilemedi');
    expect(region).toHaveTextContent('Bağlantı koptu.');
    await user.click(screen.getByRole('button', { name: 'Bildirimi kapat' }));
    expect(region).not.toHaveTextContent('Transfer gönderilemedi');
  });

  it('Toast_ErrorIsAssertive_SuccessIsPolite', async () => {
    const user = userEvent.setup();
    renderToasts();
    await user.click(screen.getByRole('button', { name: 'fail' }));
    await user.click(screen.getByRole('button', { name: 'ok' }));
    const alert = screen.getByRole('alert');
    const status = screen.getByRole('status');
    expect(alert).toHaveAttribute('aria-live', 'assertive');
    expect(alert).toHaveTextContent('Transfer gönderilemedi');
    expect(alert).not.toHaveTextContent('Transfer gönderildi');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('Transfer gönderildi');
    expect(status).not.toHaveTextContent('Transfer gönderilemedi');
  });

  it('Toast_KeepsAtMostFour', async () => {
    const user = userEvent.setup();
    renderToasts();
    for (let i = 0; i < 6; i++) await user.click(screen.getByRole('button', { name: 'fail' }));
    expect(screen.getAllByText('Transfer gönderilemedi')).toHaveLength(4);
  });
});
