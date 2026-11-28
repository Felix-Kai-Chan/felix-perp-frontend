/**
 * Fixed market coverage for FELIX PerpDEX.
 *
 * The nine crypto quote markets are spot-style display markets: BTC, ETH, SOL,
 * BNB, XRP, DOGE, ADA, AVAX and LINK. BTC-PERP is kept separate as the only
 * live trading market and is not part of `CRYPTO_MARKETS`.
 */

export type MarketKind = 'crypto' | 'stock';
export type MarketGroup = 'crypto' | 'index' | 'stocks';

export interface MarketConfig {
  /** Stable route/anchor id, e.g. `btc-perp`. */
  id: string;
  /** Display symbol, e.g. `BTC-PERP`. */
  symbol: string;
  /** Human readable name, e.g. `Bitcoin`. */
  name: string;
  kind: MarketKind;
  group: MarketGroup;
  /** True only for markets with a live backend order book. */
  tradable: boolean;
}

export const PRIMARY_MARKET_ID = 'btc-perp';

export const CRYPTO_MARKETS: MarketConfig[] = [
  { id: 'btc', symbol: 'BTC', name: 'Bitcoin', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'eth', symbol: 'ETH', name: 'Ethereum', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'sol', symbol: 'SOL', name: 'Solana', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'bnb', symbol: 'BNB', name: 'BNB', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'xrp', symbol: 'XRP', name: 'XRP', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'doge', symbol: 'DOGE', name: 'Dogecoin', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'ada', symbol: 'ADA', name: 'Cardano', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'avax', symbol: 'AVAX', name: 'Avalanche', kind: 'crypto', group: 'crypto', tradable: false },
  { id: 'link', symbol: 'LINK', name: 'Chainlink', kind: 'crypto', group: 'crypto', tradable: false },
];

export const BINANCE_SYMBOL_BY_MARKET: Record<string, string> = {
  BTC: 'BTCUSDT',
  'BTC-PERP': 'BTCUSDT',
  ETH: 'ETHUSDT',
  SOL: 'SOLUSDT',
  BNB: 'BNBUSDT',
  XRP: 'XRPUSDT',
  DOGE: 'DOGEUSDT',
  ADA: 'ADAUSDT',
  AVAX: 'AVAXUSDT',
  LINK: 'LINKUSDT',
};

export const STOCK_MARKETS: MarketConfig[] = [
  { id: 'nasdaq-composite', symbol: 'NASDAQ', name: 'NASDAQ Composite', kind: 'stock', group: 'index', tradable: false },
  { id: 'nasdaq-100', symbol: 'NDX', name: 'NASDAQ-100', kind: 'stock', group: 'index', tradable: false },
  { id: 'aapl', symbol: 'AAPL', name: 'Apple', kind: 'stock', group: 'stocks', tradable: false },
  { id: 'nvda', symbol: 'NVDA', name: 'NVIDIA', kind: 'stock', group: 'stocks', tradable: false },
  { id: 'orcl', symbol: 'ORCL', name: 'Oracle', kind: 'stock', group: 'stocks', tradable: false },
  { id: 'amzn', symbol: 'AMZN', name: 'Amazon', kind: 'stock', group: 'stocks', tradable: false },
  { id: 'tsla', symbol: 'TSLA', name: 'Tesla', kind: 'stock', group: 'stocks', tradable: false },
];

/** All read-only markets (crypto minus BTC-PERP, plus every stock symbol). */
export const READ_ONLY_MARKETS: MarketConfig[] = [
  ...CRYPTO_MARKETS.filter((market) => !market.tradable),
  ...STOCK_MARKETS,
];

export const PRIMARY_MARKET: MarketConfig = {
  id: PRIMARY_MARKET_ID,
  symbol: 'BTC-PERP',
  name: 'Bitcoin Perpetual',
  kind: 'crypto',
  group: 'crypto',
  tradable: true,
};
