import { useRef, useState } from 'react';
import type { ApiResult } from '../../api/client';
import { ApiError, networkError } from '../../api/errors';
import { newIdempotencyKey } from '../../lib/idempotency';

export type MoneyIntentState = 'idle' | 'confirming' | 'sending' | 'succeeded' | 'failed' | 'error';

type Snapshot<TReq, TRes> = {
  state: MoneyIntentState;
  request: TReq | null;
  // The created transaction (succeeded) or the stored Failed one from the 422 body (failed).
  result: TRes | null;
  // The server answered from its idempotency store: nothing was executed again.
  replayed: boolean;
  error: ApiError | null;
};

type Options<TReq> = {
  // The server recorded an outcome (201 or 422): balances and history changed.
  onRecorded?: (request: TReq) => void;
  // Any other error, e.g. to copy 400 field messages into the form.
  onError?: (error: ApiError, request: TReq) => void;
  // The dialog was closed while the outcome is unknown: the transfer may have happened.
  onUncertain?: (request: TReq) => void;
};

// No response, or the server broke mid-way: the request may or may not have been executed.
export function isUnknownOutcome(error: ApiError): boolean {
  return error.status === 0 || error.status >= 500;
}

// Request bodies are plain JSON values, so a structural compare is enough.
export function sameRequest(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameRequest((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * One money intent = one Idempotency-Key, bound to the parsed request body.
 *
 *   idle ──open──▶ confirming ──confirm──▶ sending ──201──▶ succeeded
 *     ▲               │                      │  └────422──▶ failed
 *     └──cancel───────┘                      └──other──▶ error ──retry──▶ sending (same key)
 *
 * `open` reuses the stored key when the body equals the stored body, otherwise makes a new one.
 * The (key, body) pair is dropped only by a definitive answer: 201, 422 or 409.
 */
export function useMoneyIntent<TReq, TRes>(
  send: (request: TReq, idempotencyKey: string) => Promise<ApiResult<TRes>>,
  { onRecorded, onError, onUncertain }: Options<TReq> = {},
) {
  const [snap, setSnap] = useState<Snapshot<TReq, TRes>>({
    state: 'idle',
    request: null,
    result: null,
    replayed: false,
    error: null,
  });
  // A request whose outcome is still unknown after the user closed the dialog.
  const [uncertain, setUncertain] = useState<TReq | null>(null);
  // Refs, not state: two clicks in the same tick must both see the request already in flight.
  const inFlight = useRef(false);
  const pair = useRef<{ key: string; body: TReq } | null>(null);

  function settled(request: TReq) {
    pair.current = null;
    setUncertain((u) => (u !== null && sameRequest(u, request) ? null : u));
  }

  async function run(request: TReq, idempotencyKey: string) {
    inFlight.current = true;
    setSnap((s) => ({ ...s, state: 'sending', error: null }));
    try {
      const { data, replayed } = await send(request, idempotencyKey);
      settled(request);
      setSnap({ state: 'succeeded', request, result: data, replayed, error: null });
      onRecorded?.(request);
    } catch (e) {
      const error = e instanceof ApiError ? e : networkError();
      if (error.status === 422 && error.code === 'businessRule' && error.data) {
        settled(request);
        setSnap({ state: 'failed', request, result: error.data as TRes, replayed: error.replayed, error });
        onRecorded?.(request);
        return;
      }
      // 409: this key already belongs to another body; the next attempt gets a fresh one.
      if (error.status === 409) settled(request);
      setSnap({ state: 'error', request, result: null, replayed: false, error });
      onError?.(error, request);
    } finally {
      inFlight.current = false;
    }
  }

  function open(request: TReq) {
    if (inFlight.current) return;
    // Same body as the last attempt (even after edits that were undone): same intent, same key.
    if (!pair.current || !sameRequest(pair.current.body, request)) {
      pair.current = { key: newIdempotencyKey(), body: request };
    }
    setSnap({ state: 'confirming', request, result: null, replayed: false, error: null });
  }

  function confirm() {
    if (inFlight.current || snap.state !== 'confirming' || !pair.current) return;
    void run(pair.current.body, pair.current.key);
  }

  function retry() {
    if (inFlight.current || snap.state !== 'error' || !snap.request) return;
    pair.current ??= { key: newIdempotencyKey(), body: snap.request };
    void run(pair.current.body, pair.current.key);
  }

  // Closes the dialog; the (key, body) pair stays.
  function cancel() {
    if (inFlight.current) return;
    if (snap.state === 'error' && snap.error && snap.request && isUnknownOutcome(snap.error)) {
      setUncertain(snap.request);
      onUncertain?.(snap.request);
    }
    setSnap((s) => ({ ...s, state: 'idle', error: null }));
  }

  // The form changed: clear the outcome on screen. The pair stays; `open` decides by the body.
  function reset() {
    if (inFlight.current) return;
    setSnap({ state: 'idle', request: null, result: null, replayed: false, error: null });
  }

  return { ...snap, uncertain: uncertain !== null, open, confirm, retry, cancel, reset };
}
