import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './Button';
import { Money } from './Money';
import { StatusText } from './StatusText';

describe('Money', () => {
  it('Money_CreditIsGreenWithPlus_DebitHasMinusAndInk', () => {
    render(
      <>
        <Money amount={1250.5} currency="TRY" direction="Credit" />
        <Money amount={-75} currency="USD" direction="Debit" />
      </>,
    );
    const credit = screen.getByText('+1.250,50', { exact: false });
    expect(credit).toHaveTextContent('+1.250,50 ₺');
    expect(credit).toHaveAttribute('data-tone', 'pos');
    const debit = screen.getByText('−75,00', { exact: false });
    expect(debit).toHaveTextContent('−75,00 USD');
    expect(debit).toHaveAttribute('data-tone', 'ink');
  });

  it('Money_WithoutDirection_IsUnsigned_MutedWhenAsked', () => {
    render(<Money amount={23030.96} currency="EUR" muted />);
    const value = screen.getByText('23.030,96', { exact: false });
    expect(value).toHaveTextContent('23.030,96 EUR');
    expect(value).toHaveAttribute('data-tone', 'muted');
  });
});

describe('Money ink', () => {
  it('Money_InkCredit_KeepsPlusWithoutGreen', () => {
    render(<Money amount={6420} currency="TRY" direction="Credit" ink />);
    const value = screen.getByText('+6.420,00', { exact: false });
    expect(value).toHaveTextContent('+6.420,00 ₺');
    expect(value).toHaveAttribute('data-tone', 'ink');
  });
});

describe('Money negative', () => {
  it('Money_NegativeWithoutDirection_UsesMinusSign', () => {
    render(<Money amount={-12.5} currency="TRY" />);
    expect(screen.getByText('−12,50', { exact: false })).toHaveTextContent('−12,50 ₺');
  });
});

describe('StatusText', () => {
  it('StatusText_Failed_ShowsReason', () => {
    render(<StatusText status="Failed" failureReason="InsufficientFunds" />);
    expect(screen.getByText('Gerçekleşmedi · yetersiz bakiye', { exact: false })).toHaveAttribute('data-tone', 'danger');
  });

  it('StatusText_CompletedAndPending_UseTheirLabels', () => {
    render(
      <>
        <StatusText status="Completed" />
        <StatusText status="Pending" />
      </>,
    );
    expect(screen.getByText('Tamamlandı')).toHaveAttribute('data-tone', 'muted');
    expect(screen.getByText('Beklemede')).toHaveAttribute('data-tone', 'muted');
  });
});

describe('Button', () => {
  it('Button_Busy_IsDisabled', () => {
    render(
      <Button variant="primary" busy>
        Onayla ve gönder
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Onayla ve gönder' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});
