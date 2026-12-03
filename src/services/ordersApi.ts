import { fetchJson } from './apiClient';
import { API_ROUTES } from '../config/api';

/** Role of an order, inferred from fills. UNFILLED = no fills. */
export type OrderRole = 'MAKER' | 'TAKER' | 'BOTH' | 'UNFILLED';

/** One row of the all-orders list (GET /api/orders/all). */
export interface AllOrder {
  order_id: string;
  wallet: string;
  role: OrderRole;
  symbol: string;
  side: 'BUY' | 'SELL';
  price: string;
  original_qty: string;
  filled_qty: string;
  remaining_qty: string;
  status: string;
  tif: string;
  created_at: string;
  updated_at: string;
}

/** One associated fill inside an order detail. */
export interface OrderFill {
  fill_id: number;
  role: 'MAKER' | 'TAKER';
  price: string;
  qty: string;
  created_at: string;
  settlement_status: string;
  tx_hash?: string;
  block_number?: number;
  confirmed_at?: string;
}

/** Full order detail (GET /api/orders/{id}/detail). No full signature returned. */
export interface OrderDetail {
  order_id: string;
  wallet: string;
  role: OrderRole;
  symbol: string;
  side: 'BUY' | 'SELL';
  price: string;
  original_qty: string;
  filled_qty: string;
  remaining_qty: string;
  status: string;
  tif: string;
  nonce: string;
  expiry: number;
  fee_rate: string;
  is_long: boolean;
  created_at: string;
  fills: OrderFill[];
}

export interface AllOrdersFilter {
  orderId?: string;
  wallet?: string;
  symbol?: string;
  role?: OrderRole | '';
  side?: 'BUY' | 'SELL' | '';
  statuses?: string[];
  startTime?: string;
  endTime?: string;
}

export interface AllOrdersPage {
  orders: AllOrder[];
  nextCursor: string;
}

function buildQuery(f: AllOrdersFilter, cursor: string, limit: number): string {
  const p = new URLSearchParams();
  if (f.orderId) p.set('order_id', f.orderId);
  if (f.wallet) p.set('wallet', f.wallet);
  if (f.symbol) p.set('symbol', f.symbol);
  if (f.role) p.set('role', f.role);
  if (f.side) p.set('side', f.side);
  if (f.statuses && f.statuses.length) p.set('status', f.statuses.join(','));
  if (f.startTime) p.set('start_time', f.startTime);
  if (f.endTime) p.set('end_time', f.endTime);
  if (cursor) p.set('cursor', cursor);
  p.set('limit', String(limit));
  const qs = p.toString();
  return qs ? `?${qs}` : '';
}

export async function listAllOrders(
  filter: AllOrdersFilter,
  cursor = '',
  limit = 50,
): Promise<AllOrdersPage> {
  const data = await fetchJson<{ orders: AllOrder[] | null; next_cursor: string }>(
    `${API_ROUTES.ordersAll}${buildQuery(filter, cursor, limit)}`,
  );
  return { orders: Array.isArray(data.orders) ? data.orders : [], nextCursor: data.next_cursor ?? '' };
}

export function getOrderDetail(orderID: string): Promise<OrderDetail> {
  return fetchJson<OrderDetail>(`${API_ROUTES.orders}/${encodeURIComponent(orderID)}/detail`);
}
