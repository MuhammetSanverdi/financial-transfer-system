import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Money } from './Money';
import { ReceiptCard } from './ReceiptCard';

describe('ReceiptCard', () => {
  it('ReceiptCard_Failed_ShowsAmountRowsReasonAndActions', () => {
    render(
      <ReceiptCard
        outcome="failed"
        heading={<h1>Giden transfer</h1>}
        amount={<Money amount={30000} currency="TRY" muted inline />}
        when="1 Aralık 2026 Salı · 16:02 TSİ"
        rows={[
          { label: 'Alıcı hesap', value: '•••• 6235' },
          { label: 'İşlem no', value: 'FT20261201AAAA0001' },
        ]}
        reason="yetersiz bakiye"
        actions={<button type="button">Yeniden gönder</button>}
      />,
    );

    const receipt = screen.getByRole('article');
    expect(receipt).toHaveAttribute('data-outcome', 'failed');
    expect(screen.getByRole('heading', { level: 1, name: 'Giden transfer' })).toBeInTheDocument();
    expect(receipt).toHaveTextContent('30.000,00 ₺');
    expect(receipt).toHaveTextContent('1 Aralık 2026 Salı · 16:02 TSİ');
    const rows = receipt.querySelectorAll('dl > div');
    expect([...rows].map((r) => r.textContent)).toEqual(['Alıcı hesap•••• 6235', 'İşlem noFT20261201AAAA0001']);
    expect(receipt).toHaveTextContent('Neden: yetersiz bakiye.');
    // Actions are not printed.
    expect(within(receipt).getByRole('button', { name: 'Yeniden gönder' }).parentElement).toHaveClass('no-print');
  });
});
