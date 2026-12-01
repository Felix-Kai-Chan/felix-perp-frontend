import { API_ROUTES } from '../config/api';
import { fetchJson } from './apiClient';

export const TRADE_SYMBOL = 'BTC-PERP';

export type DepthSide = 'bids' | 'asks';

export interface DepthLevel {
  price: number; // 1e8 精度浮点（后端 fromOnChain 转换）
  qty: number;   // 1e8 精度浮点
}

export interface PriceResponse {
  symbol: string;
  unit: string;
  valid: boolean;
  mark_price: string;
  mark_price_1e8: string;
  mark_price_1e18: string;
  source: string;
  precision: { api_decimals: number; on_chain_decimals: number };
  warning?: string;
}

export interface DepthResponse {
  symbol: string;
  bids: DepthLevel[];
  asks: DepthLevel[];
}

export interface MarginPosition {
  user_addr: string;
  side: string;
  qty: string;                 // 1e8 精度字符串
  avg_price: string;           // 1e8 精度字符串
  notional_value: string;      // USDT 1e18 字符串
  initial_margin: string;      // USDT 1e18 字符串
  unrealized_pnl: string;      // USDT 1e18 字符串
  equity: string;              // USDT 1e18 字符串
  maintenance_margin: string;  // USDT 1e18 字符串
  margin_ratio: number;
  liquidation_price: number;   // 1e8 精度浮点
  can_liquidate: boolean;
}

export interface MarginResponse {
  mark_price: string;
  mark_price_1e8: string;
  mark_source: string;
  unit: string;
  precision: {
    qty_decimals: number;
    price_decimals: number;
    usdt_decimals: number;
  };
  positions: MarginPosition[];
}

/** 账户资金桶快照（GET /api/account），USDT 1e18 整数字符串。 */
export interface AccountResponse {
  user: string;
  unit: string;
  balance: string;          // 账户余额（交易余额）
  available: string;        // 可用保证金
  order_reserved: string;   // 挂单占用
  position_reserved: string;// 持仓占用
  reserved: string;         // order_reserved + position_reserved
  realized_pnl: string;     // 已实现盈亏（USDT 1e18）
}

/** 单条资金流水（GET /api/ledger）。 */
export interface LedgerEntry {
  id: number;
  order_id: string;
  kind: string;
  amount: string;           // USDT 1e18 字符串
  balance_after: string;
  order_reserved_after: string;
  position_reserved_after: string;
  created_at: string;
}

/** 单条链上充值事件（GET /api/deposits）。 */
export interface DepositEntry {
  tx_hash: string;
  log_index: number;
  amount: string;       // USDT 1e18 字符串
  block_number: number;
  block_hash: string;
  created_at: string;
}

interface LedgerResponseRaw {
  user: string;
  unit: string;
  entries: LedgerEntry[];
}

interface DepositsResponseRaw {
  user: string;
  unit: string;
  deposits: DepositEntry[];
}

export type OrderSide = 'buy' | 'sell';
export type TimeInForce = 'GTC' | 'IOC' | 'FOK';

export interface OrderRequest {
  client_order_id: string;
  symbol: string;
  maker: string;
  taker: string;
  base_token: string;
  quote_token: string;
  is_long: boolean;
  price: string;   // 1e8 精度十进制整数字符串
  qty: string;     // 1e8 精度十进制整数字符串
  nonce: string;
  expiry: number;
  fee_rate: string;
  tif?: TimeInForce;
  signature: string;
}

export interface FillResult {
  event_id?: string;
  fill_id?: number;
  maker_order_id: string;
  taker_order_id: string;
  maker: string;
  taker: string;
  price: string;
  qty: string;
}

export interface OrderResult {
  client_order_id: string;
  status: string;
  original_qty?: string;
  filled_qty?: string;
  remaining_qty?: string;
  entered_book?: boolean;
  fully_filled?: boolean;
  stopped_by_stp?: boolean;
  fills?: FillResult[];
}

export interface OrderView {
  order_id: string;
  user_addr: string;
  side: string;
  price: string;
  original_qty: string;
  filled_qty: string;
  remaining_qty: string;
  status: string;
  created_at: string;
}

export interface FillView {
  fill_id: number;
  maker_order_id: string;
  taker_order_id: string;
  maker_user: string;
  taker_user: string;
  price: string;
  qty: string;
  created_at: string;
  settled_at?: string | null;
}

interface ListOrdersResponse {
  orders: OrderView[];
  next_cursor: string;
}

interface ListFillsResponse {
  fills: FillView[];
  next_cursor: string;
}

async function request<T>(
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
): Promise<T> {
  return fetchJson<T>(path, { ...init, signal });
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  return request<T>(path, { headers: { Accept: 'application/json' } }, signal);
}

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, signal);
}

export async function fetchPrice(signal?: AbortSignal): Promise<PriceResponse> {
  return getJson<PriceResponse>(API_ROUTES.price, signal);
}

/** BTC-PERP 下单签名所需的链上身份（GET /api/trade/config，来自后端部署配置）。 */
export interface TradeConfigResponse {
  chain_id: number;
  verifying_contract: string;
  base_token: string;
  quote_token: string;
  taker: string;
  fee_rate: string;
}

export async function fetchTradeConfig(signal?: AbortSignal): Promise<TradeConfigResponse> {
  return getJson<TradeConfigResponse>(API_ROUTES.tradeConfig, signal);
}

export async function fetchOrder(id: string, user: string, signal?: AbortSignal): Promise<OrderView> {
  const query = new URLSearchParams({ user });
  return getJson<OrderView>(`${API_ROUTES.orders}/${encodeURIComponent(id)}?${query}`, signal);
}

export async function fetchDepth(signal?: AbortSignal): Promise<DepthResponse> {
  return getJson<DepthResponse>(API_ROUTES.depth, signal);
}

export async function fetchMargin(signal?: AbortSignal): Promise<MarginResponse> {
  return getJson<MarginResponse>(API_ROUTES.margin, signal);
}

export async function placeOrder(req: OrderRequest, signal?: AbortSignal): Promise<OrderResult> {
  return postJson<OrderResult>(API_ROUTES.orders, req, signal);
}

export async function cancelOrder(
  params: { id: string; maker: string; sig: string; nonce: string; expiry: string },
  signal?: AbortSignal,
): Promise<{ ok: boolean; cancelled: string }> {
  const query = new URLSearchParams({
    id: params.id,
    maker: params.maker,
    sig: params.sig,
    nonce: params.nonce,
    expiry: params.expiry,
  }).toString();
  return request<{ ok: boolean; cancelled: string }>(
    `${API_ROUTES.orders}?${query}`,
    { method: 'DELETE' },
    signal,
  );
}

export interface ListOrdersParams {
  user: string;
  status?: string;
  cursor?: string;
  limit?: number;
}

export async function listOrders(
  params: ListOrdersParams,
  signal?: AbortSignal,
): Promise<ListOrdersResponse> {
  const query = new URLSearchParams({ user: params.user });
  if (params.status) query.set('status', params.status);
  if (params.cursor) query.set('cursor', params.cursor);
  if (params.limit != null) query.set('limit', String(params.limit));
  return getJson<ListOrdersResponse>(`${API_ROUTES.orders}?${query}`, signal);
}

export interface ListFillsParams {
  user: string;
  order_id?: string;
  cursor?: string;
  limit?: number;
}

export async function listFills(
  params: ListFillsParams,
  signal?: AbortSignal,
): Promise<ListFillsResponse> {
  const query = new URLSearchParams({ user: params.user });
  if (params.order_id) query.set('order_id', params.order_id);
  if (params.cursor) query.set('cursor', params.cursor);
  if (params.limit != null) query.set('limit', String(params.limit));
  return getJson<ListFillsResponse>(`${API_ROUTES.fills}?${query}`, signal);
}
export async function fetchAccount(
  user: string,
  signal?: AbortSignal,
): Promise<AccountResponse> {
  const query = new URLSearchParams({ user });
  return getJson<AccountResponse>(`${API_ROUTES.account}?${query}`, signal);
}

export async function fetchLedger(
  user: string,
  limit = 50,
  signal?: AbortSignal,
): Promise<LedgerResponseRaw> {
  const query = new URLSearchParams({ user, limit: String(limit) });
  return getJson<LedgerResponseRaw>(`${API_ROUTES.ledger}?${query}`, signal);
}

export async function fetchDeposits(
  user: string,
  limit = 50,
  signal?: AbortSignal,
): Promise<DepositsResponseRaw> {
  const query = new URLSearchParams({ user, limit: String(limit) });
  return getJson<DepositsResponseRaw>(`${API_ROUTES.deposits}?${query}`, signal);
}
