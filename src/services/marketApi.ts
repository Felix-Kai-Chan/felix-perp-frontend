import { API_BASE, API_ROUTES } from '../config/api';
import { BINANCE_SYMBOL_BY_MARKET } from '../config/markets';

/**
 * Read-only market data client (Stage 3).
 *
 * Every call here is display-only: nothing in this module touches orders,
 * margin, funding or the on-chain mark price.
 */

export type MarketType = 'crypto' | 'stocks' | 'index';

export interface MarketQuote {
  symbol: string;
  market_type: string;
  tradable: boolean;
  name?: string;
  price: string;
  change_24h_pct: string;
  volume_24h: string;
  quote_ccy: string;
  source: string;
  updated_at: number;
  delay_seconds: number;
  stale: boolean;
  configured: boolean;
  coverage?: string;
  market_status?: string;
  unavailable_reason?: string;
  error?: string;
}

export interface MarketListResponse {
  type: string;
  updated_at: number;
  count: number;
  stale: boolean;
  unavailable: boolean;
  items: MarketQuote[];
  error?: string;
}

export interface Candle {
  t: number;
  o: string;
  h: string;
  l: string;
  c: string;
  v: string;
}

export interface CandlesResponse {
  symbol: string;
  market_type: string;
  interval: string;
  source: string;
  delay_seconds: number;
  updated_at: number;
  stale: boolean;
  candles: Candle[];
  error?: string;
}

/** 来自 Binance 实时行情服务的 Ticker 快照（与 :8090 /api/v1/market/tickers 字段一致）。 */
export interface RealtimeTicker {
  symbol: string;
  last_price: string;
  bid_price: string;
  ask_price: string;
  high_24h: string;
  low_24h: string;
  volume_24h: string;
  quote_volume_24h: string;
  change_percent_24h: string;
  event_time: string;
  updated_at: string;
}

export interface ProviderStatus {
  provider: string;
  configured: boolean;
  coverage?: string;
  available: boolean;
  last_success_ms?: number;
  last_attempt_ms?: number;
  last_error?: string;
  delay_seconds?: number;
  note?: string;
}

export interface MarketStatusResponse {
  generated_at: number;
  crypto: ProviderStatus;
  stocks: ProviderStatus;
  indices: ProviderStatus;
  sources: ProviderStatus[];
}

const MARKET_ROUTES = {
  list: `${API_ROUTES.markets}`,
  status: `${API_ROUTES.markets}/status`,
  ticker: (symbol: string) => `${API_ROUTES.markets}/${encodeURIComponent(symbol)}/ticker`,
  tickers: () => '/api/v1/market/tickers',
  candles: (symbol: string, interval: string, limit: number) =>
    `${API_ROUTES.markets}/${encodeURIComponent(symbol)}/candles?interval=${encodeURIComponent(interval)}&limit=${limit}`,
};

async function getJson<T>(path: string, signal?: AbortSignal, timeoutMs = 15_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onAbort);
    }
  }
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`market API ${path} failed with status ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export function fetchMarketList(type: MarketType | 'all', signal?: AbortSignal): Promise<MarketListResponse> {
  return getJson<MarketListResponse>(`${MARKET_ROUTES.list}?type=${type}`, signal);
}

export function fetchMarketStatus(signal?: AbortSignal): Promise<MarketStatusResponse> {
  return getJson<MarketStatusResponse>(MARKET_ROUTES.status, signal);
}

export function fetchCandles(
  symbol: string,
  interval: string,
  limit = 200,
  signal?: AbortSignal,
): Promise<CandlesResponse> {
  return getJson<CandlesResponse>(MARKET_ROUTES.candles(symbol, interval, limit), signal);
}

/** ---- Realtime market-data service (CEX-style, :8090) ---- */

/** Raw Kline as returned by GET /api/v1/market/klines (Binance decimal strings). */
export interface Kline {
  symbol: string;
  interval: string;
  open_time: string;
  close_time: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
  quote_volume: string;
  trade_count: number;
  is_closed: boolean;
}

/**
 * Maps a FELIX market symbol to the upstream Binance pair used by the realtime
 * market-data service. e.g. BTC-PERP -> BTCUSDT. Returns null for symbols with
 * no Binance spot pair (e.g. stocks), which then keep the legacy REST polling.
 */
export function toUpstreamSymbol(symbol: string): string | null {
  return BINANCE_SYMBOL_BY_MARKET[symbol.toUpperCase()] ?? null;
}

/** GET /api/v1/market/klines (realtime service) mapped to the chart Candle shape. */
export async function fetchKlines(
  upstreamSymbol: string,
  interval: string,
  limit = 200,
  signal?: AbortSignal,
): Promise<CandlesResponse> {
  const path =
    `/api/v1/market/klines?symbol=${encodeURIComponent(upstreamSymbol)}` +
    `&interval=${encodeURIComponent(interval)}&limit=${limit}`;
  const rows = await getJson<Kline[]>(path, signal);
  const candles: Candle[] = rows.map((row) => ({
    t: new Date(row.open_time).getTime(),
    o: row.open,
    h: row.high,
    l: row.low,
    c: row.close,
    v: row.volume,
  }));
  return {
    symbol: upstreamSymbol,
    market_type: 'crypto',
    interval,
    source: 'binance-ws',
    delay_seconds: 0,
    updated_at: Date.now(),
    stale: false,
    candles,
  };
}

/** GET /api/v1/market/tickers（realtime service，不传 symbols 时返回全部配置交易对）。 */
export async function fetchRealtimeTickers(symbols?: string[]): Promise<RealtimeTicker[]> {
  let path = MARKET_ROUTES.tickers();
  if (symbols && symbols.length > 0) {
    path += `?symbols=${encodeURIComponent(symbols.join(','))}`;
  }
  return getJson<RealtimeTicker[]>(path);
}

/** Quotes keyed by symbol for table rendering. */
export function indexQuotes(items: MarketQuote[]): Record<string, MarketQuote> {
  const out: Record<string, MarketQuote> = {};
  for (const item of items) {
    out[item.symbol] = item;
  }
  return out;
}

/**
 * BTC-PERP mark price (read-only, from GET /api/price).
 *
 * The backend reads MarkPriceOracle.getMarkPriceSafe on-chain. This is the ONLY
 * source used for "mark price" anywhere in the UI: spot BTC quotes are never
 * presented as a mark price.
 */
export interface MarkPriceResponse {
  symbol: string;
  unit: string;
  valid: boolean;
  mark_price: string;
  mark_price_1e8: string;
  mark_price_1e18?: string;
  source: string;
  warning?: string;
}

export async function fetchMarkPrice(signal?: AbortSignal): Promise<MarkPriceResponse> {
  return getJson<MarkPriceResponse>(API_ROUTES.price, signal, 8_000);
}
