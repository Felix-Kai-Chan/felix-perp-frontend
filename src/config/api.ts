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
 */
const RAW_BASE = (import.meta.env.VITE_FELIX_API_BASE as string | undefined) ?? '';

export const API_BASE = RAW_BASE.trim().replace(/\/+$/, '');

export const API_ROUTES = {
  price: '/api/price',
  // BTC-PERP 下单 EIP-712 签名所需的链上身份（自动读取，替代构建期 VITE_ 环境变量）。
  tradeConfig: '/api/trade/config',
  margin: '/api/margin',
  depth: '/api/depth',
  orders: '/api/orders',
  fills: '/api/fills',
  account: '/api/account',
  ledger: '/api/ledger',
  deposits: '/api/deposits',
  /** Read-only market data (Stage 3). */
  markets: '/api/markets',
  settlements: '/api/settlements',
  relayer: '/api/relayer',
} as const;
