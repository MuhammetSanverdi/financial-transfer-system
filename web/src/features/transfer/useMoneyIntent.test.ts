import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ApiResult } from '../../api/client';
import { ApiError, networkError } from '../../api/errors';
import { useMoneyIntent } from './useMoneyIntent';

type Req = { amount: number };
type Res = { number: string };

const ok = (number = 'FT1'): ApiResult<Res> => ({ data: { number }, replayed: false });

function setup(send: (req: Req, key: string) => Promise<ApiResult<Res>>) {
  const mock = vi.fn(send);
  const onRecorded = vi.fn();
  const onUncertain = vi.fn();
  const hook = renderHook(() => useMoneyIntent<Req, Res>(mock, { onRecorded, onUncertain }));
  const keys = () => mock.mock.calls.map((c) => c[1]);
  return { mock, onRecorded, onUncertain, hook, keys };
}

describe('useMoneyIntent', () => {
  it('useMoneyIntent_Retry_ReusesSameKey', async () => {
    const { hook, keys } = setup(vi.fn().mockRejectedValueOnce(networkError()).mockResolvedValueOnce(ok()));

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    expect(hook.result.current.state).toBe('error');
    await act(async () => hook.result.current.retry());

    expect(hook.result.current.state).toBe('succeeded');
    expect(keys()).toHaveLength(2);
    expect(keys()[1]).toBe(keys()[0]);
  });

  it('useMoneyIntent_Reset_CreatesNewKeyOnNextOpen', async () => {
    const { hook, keys } = setup(vi.fn().mockRejectedValue(networkError()));

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    act(() => hook.result.current.cancel());
    // The form was edited: a different body is a different intent.
    act(() => hook.result.current.reset());
    act(() => hook.result.current.open({ amount: 12 }));
    await act(async () => hook.result.current.confirm());

    expect(keys()).toHaveLength(2);
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it('useMoneyIntent_EditRevertedAfterUnknownOutcome_ReusesKey', async () => {
    const { hook, keys } = setup(vi.fn().mockRejectedValue(networkError()));

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    act(() => hook.result.current.cancel());
    act(() => hook.result.current.reset());
    act(() => hook.result.current.reset());
    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());

    expect(keys()[1]).toBe(keys()[0]);
  });

  it('useMoneyIntent_CancelAfterUnknownOutcome_IsUncertainUntilSettled', async () => {
    const { hook, keys, onUncertain } = setup(vi.fn().mockRejectedValueOnce(networkError()).mockResolvedValueOnce(ok()));

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    act(() => hook.result.current.cancel());
    expect(hook.result.current.uncertain).toBe(true);
    expect(onUncertain).toHaveBeenCalledWith({ amount: 10 });

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    expect(hook.result.current.state).toBe('succeeded');
    expect(hook.result.current.uncertain).toBe(false);
    expect(keys()[1]).toBe(keys()[0]);
  });

  it('useMoneyIntent_DoubleConfirm_SendsOnce', async () => {
    let release: (r: ApiResult<Res>) => void = () => {};
    const { hook, mock } = setup(() => new Promise((resolve) => (release = resolve)));

    act(() => hook.result.current.open({ amount: 10 }));
    // Same tick, same render: the second call sees only the ref.
    act(() => {
      hook.result.current.confirm();
      hook.result.current.confirm();
    });
    expect(hook.result.current.state).toBe('sending');
    act(() => hook.result.current.confirm());
    await act(async () => release(ok()));

    expect(mock).toHaveBeenCalledTimes(1);
    expect(hook.result.current.state).toBe('succeeded');
  });

  it('useMoneyIntent_CancelThenOpenSameRequest_KeepsKey', async () => {
    const { hook, keys } = setup(vi.fn().mockRejectedValue(networkError()));

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    act(() => hook.result.current.cancel());
    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    act(() => hook.result.current.cancel());
    act(() => hook.result.current.open({ amount: 11 }));
    await act(async () => hook.result.current.confirm());

    expect(keys()[1]).toBe(keys()[0]);
    expect(keys()[2]).not.toBe(keys()[0]);
  });

  it('useMoneyIntent_BusinessFailure_IsFailedAndNextOpenGetsNewKey', async () => {
    const failed = new ApiError(422, { code: 'businessRule', title: 'Insufficient funds.', data: { number: 'FT9' } });
    const { hook, keys, onRecorded } = setup(vi.fn().mockRejectedValueOnce(failed).mockResolvedValueOnce(ok()));

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    expect(hook.result.current.state).toBe('failed');
    expect(hook.result.current.result).toEqual({ number: 'FT9' });
    expect(onRecorded).toHaveBeenCalledTimes(1);

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it('useMoneyIntent_Conflict_RetryUsesNewKey', async () => {
    const conflict = new ApiError(409, { code: 'conflict' });
    const { hook, keys } = setup(vi.fn().mockRejectedValueOnce(conflict).mockResolvedValueOnce(ok()));

    act(() => hook.result.current.open({ amount: 10 }));
    await act(async () => hook.result.current.confirm());
    await act(async () => hook.result.current.retry());

    expect(hook.result.current.state).toBe('succeeded');
    expect(keys()[1]).not.toBe(keys()[0]);
  });
});
