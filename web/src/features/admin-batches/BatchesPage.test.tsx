import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '../../api/session';
import { json, renderApp, signIn } from '../../test/auth';

const completed = {
  id: 'b1',
  createdAt: '2026-11-20T09:00:00Z',
  sourceAccountId: 'a1',
  sourceAccountNumber: '1000000000000017',
  customerName: 'Ayşe Yılmaz',
  currency: 'TRY',
  itemCount: 2,
  totalAmount: 150,
  status: 'Completed',
  failureReason: null,
};
const failed = {
  ...completed,
  id: 'b2',
  customerName: 'Mehmet Kaya',
  totalAmount: 800000,
  status: 'Failed',
  failureReason: 'InsufficientFunds',
};

describe('BatchesPage', () => {
  let urls: string[];

  beforeEach(() => {
    urls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        urls.push(input);
        if (input.includes('/api/transfer-batches/b1'))
          return json({
            data: {
              batch: completed,
              items: [
                { transactionNumber: 'FT20261120AAAAAAAAAA', targetAccountNumber: '2000000000000015', targetCustomerName: 'Ali Demir', amount: 100 },
                { transactionNumber: 'FT20261120BBBBBBBBBB', targetAccountNumber: '3000000000000013', targetCustomerName: 'Zeynep Ak', amount: 50 },
              ],
            },
          });
        if (input.includes('/api/transfer-batches/b2')) return json({ data: { batch: failed, items: [] } });
        const status = new URLSearchParams(input.split('?')[1]).get('Status');
        const items = status === 'Failed' ? [failed] : [failed, completed];
        return json({ data: { items, page: 1, pageSize: 20, totalCount: items.length } });
      }),
    );
    signIn('Admin');
  });
  afterEach(() => {
    session.clear();
    vi.unstubAllGlobals();
  });

  it('BatchesPage_ListsCompletedAndFailed_WithFailureReason', async () => {
    renderApp('/yonetim/toplu-transferler');

    expect(await screen.findByRole('link', { name: 'Ayşe Yılmaz' })).toHaveAttribute('href', '/yonetim/toplu-transferler/b1');
    expect(screen.getByRole('link', { name: 'Mehmet Kaya' })).toBeInTheDocument();
    expect(screen.getByText('yetersiz bakiye')).toBeInTheDocument();
  });

  it('BatchesPage_FailedFilter_RequestsFailedOnly', async () => {
    const user = userEvent.setup();
    renderApp('/yonetim/toplu-transferler');
    await screen.findByRole('link', { name: 'Ayşe Yılmaz' });

    await user.click(screen.getByRole('button', { name: 'Gerçekleşmeyen' }));

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Ayşe Yılmaz' })).not.toBeInTheDocument());
    expect(urls.at(-1)).toContain('Status=Failed');
    expect(screen.getByRole('button', { name: 'Gerçekleşmeyen' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('BatchDetailPage_Completed_ListsItemsLinkingToTransactions', async () => {
    renderApp('/yonetim/toplu-transferler/b1');

    expect(await screen.findByText('Ali Demir')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'FT20261120BBBBBBBBBB' })).toHaveAttribute('href', '/islemler/FT20261120BBBBBBBBBB');
  });

  it('BatchDetailPage_Failed_SaysNothingMoved', async () => {
    renderApp('/yonetim/toplu-transferler/b2');

    expect(await screen.findByText('Hiçbir transfer yapılmadı.')).toBeInTheDocument();
    expect(screen.getByText('yetersiz bakiye')).toBeInTheDocument();
  });
});
