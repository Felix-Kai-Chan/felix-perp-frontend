import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  fetchMarketList,
  fetchRealtimeTickers,
  indexQuotes,
  toUpstreamSymbol,
  type MarketQuote,
  type MarketType,
  type RealtimeTicker,
} from '../services/marketApi';
import { marketWS, type TickerData } from '../services/marketWs';
import { CRYPTO_MARKETS, PRIMARY_MARKET, BINANCE_SYMBOL_BY_MARKET, type MarketConfig } from '../config/markets';

export const DEFAULT_QUOTE_POLL_MS = 30_000;

export interface MarketQuotesState {
  items: MarketQuote[];
  quotes: Record<string, MarketQuote>;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  stale: boolean;
  empty: boolean;
  updatedAt: number;
  refresh: () => void;
}

/**
 * 所有带 Binance 映射的加密市场：BTC-PERP + 9 个现货。BTC 现货与 BTC-PERP 共享
 * BTCUSDT 上游行情，但作为独立市场行分别展示（身份保持区分）。
 */
const CRYPTO_QUOTE_MARKETS: MarketConfig[] = [PRIMARY_MARKET, ...CRYPTO_MARKETS];

type TickerSnapshot = Pick<RealtimeTicker, 'last_price' | 'change_percent_24h' | 'volume_24h' | 'updated_at'>;

/** 由 FELIX markets 配置 + Binance ticker 构造行情列表项，保持既有 MarketQuote 契约。 */
function buildCryptoQuote(
  market: MarketConfig,
  ticker?: TickerSnapshot,
  displaySymbol = market.symbol,
): MarketQuote {
  const updatedMs = ticker ? Date.parse(ticker.updated_at) : NaN;
  return {
    symbol: displaySymbol,
    market_type: 'crypto',
    tradable: market.tradable,
    name: market.name,
    price: ticker?.last_price ?? '',
    change_24h_pct: ticker?.change_percent_24h ?? '',
    volume_24h: ticker?.volume_24h ?? '',
    quote_ccy: 'USDT',
    source: 'binance-ws',
    updated_at: Number.isFinite(updatedMs) ? updatedMs : Date.now(),
    delay_seconds: 0,
    stale: false,
    configured: true,
    coverage: 'spot',
  };
}

function isCryptoQuoteSymbol(symbol: string): boolean {
  return toUpstreamSymbol(symbol) !== null;
}

function buildCryptoItemsFrom(tickers: RealtimeTicker[]): MarketQuote[] {
  const byBinance = new Map(tickers.map((ticker) => [ticker.symbol, ticker]));
  return CRYPTO_QUOTE_MARKETS.map((market) =>
    buildCryptoQuote(market, byBinance.get(binanceSymbolOf(market)!)),
  );
}

function binanceSymbolOf(market: MarketConfig): string | undefined {
  return BINANCE_SYMBOL_BY_MARKET[market.symbol];
}

/**
 * 行情列表 Hook。
 *
 * - 加密市场（BTC-PERP + 8 山寨）：来自实时行情服务 :8090，REST 快照 + WS Ticker 覆盖，
 *   最新价 / 24h 涨跌幅 / 24h 成交量实时同步（唯一数据源 Binance，不含 OKX/Bybit）。
 * - 美股/指数：保留原有 REST 轮询（Alpaca），不受本次实时链路影响。
 * - 'all'：加密实时项 + 美股/指数轮询项合并（剔除轮询结果里的 crypto，避免重复）。
 */
export function useMarketQuotes(type: MarketType | 'all', pollMs: number = DEFAULT_QUOTE_POLL_MS): MarketQuotesState {
  const wantsCrypto = type === 'crypto' || type === 'all';
  const wantsLegacy = type === 'stocks' || type === 'index' || type === 'all';

  const [cryptoItems, setCryptoItems] = useState<MarketQuote[]>([]);
  const [legacyItems, setLegacyItems] = useState<MarketQuote[]>([]);
  const [cryptoLoading, setCryptoLoading] = useState(true);
  const [legacyLoading, setLegacyLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(0);

  // ---- 加密市场：实时 REST 快照 + WS Ticker 覆盖 ----
  useEffect(() => {
    if (!wantsCrypto) {
      setCryptoItems([]);
      return undefined;
    }
    let cancelled = false;
    setCryptoLoading(true);

    fetchRealtimeTickers()
      .then((tickers) => {
        if (cancelled) {
          return;
        }
        setCryptoItems(buildCryptoItemsFrom(tickers));
        setUpdatedAt(Date.now());
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCryptoLoading(false);
        }
      });

    const subscribed = new Set<string>();
    const handlers: Array<{ binance: string; fn: (ticker: TickerData) => void }> = [];
    for (const market of CRYPTO_QUOTE_MARKETS) {
      const binance = BINANCE_SYMBOL_BY_MARKET[market.symbol];
      if (!binance || subscribed.has(binance)) {
        continue;
      }
      subscribed.add(binance);
      const fn = (ticker: TickerData) => {
        if (cancelled) {
          return;
        }
        const updatedMs = Date.parse(ticker.updated_at);
        setCryptoItems((prev) => {
          const base = prev.length > 0 ? prev : CRYPTO_QUOTE_MARKETS.map((m) => buildCryptoQuote(m));
          return base.map((item) => {
            if (toUpstreamSymbol(item.symbol) !== binance) {
              return item;
            }
            return {
              ...item,
              price: ticker.last_price || item.price,
              change_24h_pct: ticker.change_percent_24h || item.change_24h_pct,
              volume_24h: ticker.volume_24h || item.volume_24h,
              source: 'binance-ws',
              stale: false,
              updated_at: Number.isFinite(updatedMs) ? updatedMs : Date.now(),
            };
          });
        });
        setUpdatedAt(Date.now());
      };
      handlers.push({ binance, fn });
      marketWS.subscribeTicker(binance, fn);
    }

    return () => {
      cancelled = true;
      for (const handler of handlers) {
        marketWS.unsubscribeTicker(handler.binance, handler.fn);
      }
    };
  }, [wantsCrypto]);

  // ---- 美股/指数：保留原有 REST 轮询 ----
  const mountedRef = useRef(true);
  const inflightRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  const loadLegacy = useCallback(async () => {
    if (inflightRef.current) {
      return;
    }
    const controller = new AbortController();
    inflightRef.current = controller;
    setLegacyLoading(true);
    try {
      const response = await fetchMarketList(type, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) {
        return;
      }
      // 'all' 时后端也会返回 crypto；crypto 由实时服务提供，这里剔除避免重复。
      const items = (response.items ?? []).filter((item) => !isCryptoQuoteSymbol(item.symbol));
      setLegacyItems(items);
      setStale(Boolean(response.stale) || Boolean(response.unavailable));
      if (response.error) {
        setError((prev) => prev ?? response.error ?? null);
      }
    } catch (err) {
      if (!mountedRef.current || controller.signal.aborted) {
        return;
      }
      setError(err instanceof Error ? err.message : String(err));
      setStale(true);
    } finally {
      if (mountedRef.current) {
        setLegacyLoading(false);
      }
      if (inflightRef.current === controller) {
        inflightRef.current = null;
      }
    }
  }, [type]);

  useEffect(() => {
    if (!wantsLegacy) {
      setLegacyItems([]);
      return undefined;
    }
    mountedRef.current = true;
    void loadLegacy();
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
    }
    timerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadLegacy();
      }
    }, pollMs);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadLegacy();
      }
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
  }, [loadLegacy, pollMs, wantsLegacy]);

  const items = useMemo(() => {
    if (type === 'crypto') {
      return cryptoItems;
    }
    if (type === 'all') {
      return [...cryptoItems, ...legacyItems];
    }
    return legacyItems;
  }, [type, cryptoItems, legacyItems]);

  const quotes = useMemo(() => indexQuotes(items), [items]);

  const anyLoading = (wantsCrypto && cryptoLoading) || (wantsLegacy && legacyLoading);
  const hasData = items.length > 0;
  const loading = !hasData && anyLoading;
  const refreshing = hasData && anyLoading;

  const refresh = useCallback(() => {
    void loadLegacy();
    if (wantsCrypto) {
      setCryptoLoading(true);
      fetchRealtimeTickers()
        .then((tickers) => {
          setCryptoItems(buildCryptoItemsFrom(tickers));
          setUpdatedAt(Date.now());
        })
        .catch((err) => setError(err instanceof Error ? err.message : String(err)))
        .finally(() => setCryptoLoading(false));
    }
  }, [loadLegacy, wantsCrypto]);

  return {
    items,
    quotes,
    loading,
    refreshing,
    error,
    stale: type === 'crypto' ? false : stale,
    empty: !loading && items.length === 0,
    updatedAt,
    refresh,
  };
}
