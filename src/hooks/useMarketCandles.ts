import { useCallback, useEffect, useRef, useState } from 'react';

import {
  fetchCandles,
  fetchKlines,
  toUpstreamSymbol,
  type Candle,
  type CandlesResponse,
} from '../services/marketApi';
import { marketWS } from '../services/marketWs';

export interface MarketCandlesState {
  data: CandlesResponse | null;
  loading: boolean;
  error: string | null;
  empty: boolean;
  reload: () => void;
}

/** Candle duration in ms, used to derive a polling cadence for the legacy (non-crypto) path. */
const INTERVAL_MS: Record<string, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '30m': 1_800_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
  '1w': 604_800_000,
};

/** Legacy polling cadence: roughly twelve polls per candle, clamped to 5s–30s. */
const MIN_POLL_MS = 5_000;
const MAX_POLL_MS = 30_000;

function pollMsFor(interval: string): number {
  const duration = INTERVAL_MS[interval] ?? INTERVAL_MS['1m'];
  return Math.min(Math.max(Math.floor(duration / 12), MIN_POLL_MS), MAX_POLL_MS);
}

/**
 * Loads OHLCV candles for one symbol/interval.
 *
 * Crypto perps (e.g. BTC-PERP) use the realtime market-data service exactly like
 * the CEX: one REST history load (rendered with setData) followed by a WebSocket
 * kline stream that overwrites the in-progress candle via update(). Non-crypto
 * symbols keep the legacy REST polling path.
 */
export function useMarketCandles(symbol: string, interval: string, limit = 200): MarketCandlesState {
  const [data, setData] = useState<CandlesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const runRef = useRef<((force?: boolean) => void) | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    // A new symbol/interval/limit is a fresh dataset: reset to a clean first load.
    setData(null);
    setError(null);
    setLoading(true);

    const upstream = toUpstreamSymbol(symbol);

    if (upstream) {
      // --- CEX-style realtime path: one history fetch + WebSocket push. ---
      let inflight: AbortController | null = null;
      const channel = `kline_${interval}@${upstream}`;

      // 兜底重试：历史 K 线加载失败或返回为空时，按指数退避持续自愈重拉，
      // 直到拿到完整历史为止；WS 实时推送照常进行，互不影响。
      let retryTimer: ReturnType<typeof setTimeout> | null = null;
      let retryDelay = 1_000;
      const RETRY_DELAY_MAX = 15_000;

      const clearRetry = () => {
        if (retryTimer !== null) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
      };

      const scheduleRetry = () => {
        if (!mountedRef.current || retryTimer !== null) {
          return;
        }
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (!mountedRef.current) {
            return;
          }
          loadHistory(true);
        }, retryDelay);
        retryDelay = Math.min(retryDelay * 2, RETRY_DELAY_MAX);
      };

      const mergeLive = (candle: Candle) => {
        if (!mountedRef.current) {
          return;
        }
        setData((prev) => {
          const base = prev ? prev.candles.slice() : [];
          const last = base[base.length - 1];
          if (last && candle.t === last.t) {
            // Same open_time: overwrite the in-progress candle.
            base[base.length - 1] = candle;
          } else if (!last || candle.t > last.t) {
            // Newer candle: append, then trim to the window.
            base.push(candle);
            if (base.length > limit) {
              base.splice(0, base.length - limit);
            }
          } else {
            // Older than the current last bar: ignore stale data.
            return prev;
          }
          return {
            symbol,
            market_type: 'crypto',
            interval,
            source: prev?.source ?? 'binance-ws',
            delay_seconds: 0,
            updated_at: Date.now(),
            stale: false,
            candles: base,
          };
        });
      };

      const loadHistory = (force = false) => {
        if (inflight && !force) {
          return;
        }
        inflight?.abort();
        const controller = new AbortController();
        inflight = controller;
        fetchKlines(upstream, interval, limit, controller.signal)
          .then((response) => {
            if (!mountedRef.current || controller.signal.aborted) {
              return;
            }
            // Merge: keep any live candles newer than the REST history.
            setData((prev) => {
              const history = response.candles.slice();
              const live = prev ? prev.candles : [];
              const lastHist = history[history.length - 1];
              for (const candle of live) {
                if (!lastHist || candle.t > lastHist.t) {
                  history.push(candle);
                } else if (candle.t === lastHist.t) {
                  history[history.length - 1] = candle;
                }
              }
              return { ...response, candles: history };
            });
            setError(null);
            // 拿到历史即停止兜底重试；仍为空（例如后端尚未回补）则继续退避重拉。
            if (response.candles.length > 0) {
              clearRetry();
              retryDelay = 1_000;
            } else {
              scheduleRetry();
            }
          })
          .catch((err) => {
            if (!mountedRef.current || controller.signal.aborted) {
              return;
            }
            setError(err instanceof Error ? err.message : String(err));
            // 网络/超时失败：保留旧数据，退避后自动重试，无需用户手动点重试。
            scheduleRetry();
          })
          .finally(() => {
            if (inflight === controller) {
              inflight = null;
            }
            if (mountedRef.current && !controller.signal.aborted) {
              setLoading(false);
            }
          });
      };

      runRef.current = loadHistory;
      // Subscribe before the history request so the live bar is never missed.
      marketWS.subscribe(channel, mergeLive);
      loadHistory(true);

      return () => {
        mountedRef.current = false;
        clearRetry();
        marketWS.unsubscribe(channel, mergeLive);
        inflight?.abort();
        inflight = null;
        if (runRef.current === loadHistory) {
          runRef.current = null;
        }
      };
    }

    // --- Legacy REST polling path (non-crypto symbols, unchanged behaviour). ---
    let inflight: AbortController | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const run = (force = false) => {
      // Never abort a still-running poll just because a timer tick fired; wait.
      if (inflight && !force) {
        return;
      }
      inflight?.abort();
      const controller = new AbortController();
      inflight = controller;

      fetchCandles(symbol, interval, limit, controller.signal)
        .then((response) => {
          if (!mountedRef.current || controller.signal.aborted) {
            return;
          }
          setData(response);
          if (response.stale && response.candles.length === 0) {
            setError(response.error ?? 'candles unavailable');
          } else {
            setError(null);
          }
        })
        .catch((err) => {
          if (!mountedRef.current || controller.signal.aborted) {
            return;
          }
          // Keep the last good candles; the next poll tick retries.
          setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (inflight === controller) {
            inflight = null;
          }
          if (mountedRef.current && !controller.signal.aborted) {
            setLoading(false);
          }
        });
    };

    runRef.current = run;
    run(true);
    timer = setInterval(() => run(false), pollMsFor(interval));

    return () => {
      mountedRef.current = false;
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
      inflight?.abort();
      inflight = null;
      if (runRef.current === run) {
        runRef.current = null;
      }
    };
  }, [symbol, interval, limit]);

  const reload = useCallback(() => {
    // Manual retry reuses the active loader, so old candles are not cleared.
    setLoading(true);
    runRef.current?.(true);
  }, []);

  return {
    data,
    loading,
    error,
    empty: !loading && !error && (data?.candles.length ?? 0) === 0,
    reload,
  };
}
