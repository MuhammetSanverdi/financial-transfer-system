import type { components } from '../api/schema';
import { json } from './auth';

type Account = components['schemas']['AccountResponse'];

export function account(overrides: Partial<Account> = {}): Account {
  return {
    id: 'a1',
    customerId: 'c1',
    accountNumber: '1000200030004821',
    name: 'Vadesiz TL',
    currency: 'TRY',
    balance: 0,
    status: 'Active',
    createdAt: '2026-11-01T09:00:00Z',
    ...overrides,
  };
}

type Handler = Response | ((init: RequestInit | undefined, url: string) => Response);

// fetch stub that answers by "METHOD path-without-query"; anything else gets a 404.
export function routeFetch(routes: Record<string, Handler>) {
  return async (input: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${input.split('?')[0]}`;
    const handler = routes[key];
    if (!handler) return json({ status: 404, title: `Unexpected request: ${key}` }, 404);
    const response = typeof handler === 'function' ? handler(init, input) : handler;
    return response.clone();
  };
}
