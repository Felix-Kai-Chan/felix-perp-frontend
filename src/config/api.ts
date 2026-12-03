/**
 * Backend endpoint configuration.
 *
 * Stage 3: the frontend talks to the Go API through the same origin.
 * - Development: Vite proxies `/api` to the Go API (see vite.config.ts), so the
 *   old 8081/8080 mismatch disappears entirely.
 * - Production: serve the built assets behind a reverse proxy that maps `/api`
 *   to the Go API on the same origin, which avoids CORS altogether.
 *
 * `VITE_FELIX_API_BASE` still allows pointing at an explicit absolute base URL
 * (for example an isolated staging host); leave it empty to use same-origin.
 *
 * Multi-endpoint failover:
 *   VITE_FELIX_API_BASE      primary
 *   VITE_FELIX_API_BASE_2    fallback #1 (used when primary is unreachable / reconnecting)
 *   VITE_FELIX_API_BASE_3    fallback #2
 * The active endpoint is persisted in localStorage (`felix.api.base`) and all
 * `/api/*` HTTP traffic auto-fails over to the next healthy endpoint on
 * network error, timeout, or 5xx, then sticks to the one that works.
 */
const RAW_BASE = (import.meta.env.VITE_FELIX_API_BASE as string | undefined) ?? '';
const RAW_BASE_2 = (import.meta.env.VITE_FELIX_API_BASE_2 as string | undefined) ?? '';
const RAW_BASE_3 = (import.meta.env.VITE_FELIX_API_BASE_3 as string | undefined) ?? '';

function normalize(u: string): string {
  return u.trim().replace(/\/+$/, '');
}

export const API_BASE = normalize(RAW_BASE);

const API_BASES_RAW = [RAW_BASE, RAW_BASE_2, RAW_BASE_3].map(normalize).filter(Boolean);

/** Ordered candidate backends. Always non-empty (at least same-origin ""). */
export const API_BASES: readonly string[] = API_BASES_RAW.length ? API_BASES_RAW : [''];

export const API_ROUTES = {
  price: '/api/price',
  // BTC-PERP 下单 EIP-712 签名所需的链上身份（自动读取，替代构建期 VITE_ 环境变量）。
  tradeConfig: '/api/trade/config',
  margin: '/api/margin',
  depth: '/api/depth',
  orders: '/api/orders',
  ordersAll: '/api/orders/all',
  fills: '/api/fills',
  account: '/api/account',
  ledger: '/api/ledger',
  deposits: '/api/deposits',
  /** Read-only market data (Stage 3). */
  markets: '/api/markets',
  settlements: '/api/settlements',
  relayer: '/api/relayer',
  bots: '/api/bots',
} as const;

