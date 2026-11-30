import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { session } from '../api/session';
import type { components } from '../api/schema';
import { Providers } from '../app/Providers';
import { AppRouter, routes } from '../app/router';

type LoginCommandResponse = components['schemas']['LoginCommandResponse'];

export function loginResponse(role: 'Customer' | 'Admin' = 'Customer', mustChangePassword = false): LoginCommandResponse {
  return {
    accessToken: `token-${role}`,
    expiresAt: '2026-12-01T12:00:00Z',
    mustChangePassword,
    user: {
      userId: 'u1',
      email: role === 'Admin' ? 'admin@ft.local' : 'ayse@ft.local',
      role,
      customerId: role === 'Customer' ? 'c1' : null,
      fullName: role === 'Customer' ? 'Ayşe Yılmaz' : null,
    },
  };
}

export function signIn(role: 'Customer' | 'Admin' = 'Customer', mustChangePassword = false): void {
  session.setSession(loginResponse(role, mustChangePassword));
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

// The real route table in a memory router.
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <Providers>
      <AppRouter router={router} />
    </Providers>,
  );
  return router;
}
