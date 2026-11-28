import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchMarkPrice, type MarkPriceResponse } from '../services/marketApi';

export type MarkPriceStatus = 'loading' | 'live' | 'stale' | 'unavailable';

export interface MarkPriceState {
  status: MarkPriceStatus;
  /** Raw 8-decimal string exactly as returned by the API; null unless live. */
  price: string | null;
  source: string | null;
  error: string | null;
  updatedAt: number;
  refresh: () => void;
}

/** Poll interval for the mark price. The oracle is not tick-level, 15s is plenty. */
export const MARK_PRICE_POLL_MS = 15_000;

/**
 * Reads BTC-PERP mark price from GET /api/price.
 *
 * Truthfulness rules enforced here:
 * - the price string is passed through untouched, never re-derived or faked;
 * - a failed request yields `unavailable` (never a cached spot price);
 * - `valid: false` from the oracle yields `stale`, not a usable price;
 * - no state updates are applied after unmount.
 */
export function useMarkPrice(pollMs: number = MARK_PRICE_POLL_MS): MarkPriceState {
  const [status, setStatus] = useState<MarkPriceStatus>('loading');
  const [price, setPrice] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState(0);

  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (inflightRef.current) return;
    const controller = new AbortController();
    inflightRef.current = controller;
    try {
      const response: MarkPriceResponse = await fetchMarkPrice(controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;

      const numeric = Number(response.mark_price);
      if (!response.valid) {
        setStatus('stale');
        setPrice(null);
        setSource(response.source ?? null);
        setError(response.warning ?? null);
        setUpdatedAt(Date.now());
        return;
      }
      if (!response.mark_price || !Number.isFinite(numeric) || numeric <= 0) {
        setStatus('unavailable');
        setPrice(null);
        setSource(response.source ?? null);
        setError('mark price payload invalid');
        return;
      }
      setStatus('live');
      setPrice(response.mark_price);
      setSource(response.source ?? null);
      setError(null);
      setUpdatedAt(Date.now());
    } catch (err) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setStatus('unavailable');
      setPrice(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (inflightRef.current === controller) {
        inflightRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load();

    const schedule = () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        if (document.visibilityState === 'visible') void load();
      }, pollMs);
    };
    schedule();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountedRef.current = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      inflightRef.current?.abort();
      inflightRef.current = null;
    };
  }, [load, pollMs]);

  const refresh = useCallback(() => {
    void load();
  }, [load]);

  return { status, price, source, error, updatedAt, refresh };
}
