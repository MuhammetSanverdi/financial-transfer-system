import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App';

describe('App', () => {
  it('renders the brand', async () => {
    render(<App />);
    expect(await screen.findByText('FinancialTransfer')).toBeInTheDocument();
  });
});
