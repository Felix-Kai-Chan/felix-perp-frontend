import { BotConfig, BotConfigPatch } from '../config/bots';
import { fetchWithFailover } from './apiClient';

async function request(path: string, opts: RequestInit = {}): Promise<Response> {
  const res = await fetchWithFailover(path, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`bot API ${res.status}: ${body || res.statusText}`);
  }
  return res;
}

export async function listBotConfigs(): Promise<BotConfig[]> {
  const res = await request('/api/bots');
  const data = await res.json();
  return Array.isArray(data.bots) ? data.bots : [];
}

export async function getBotConfig(botId: string): Promise<BotConfig> {
  const res = await request(`/api/bots/${encodeURIComponent(botId)}`);
  return res.json();
}

export async function updateBotConfig(botId: string, patch: BotConfigPatch): Promise<BotConfig> {
  const res = await request(`/api/bots/${encodeURIComponent(botId)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  return res.json();
}

// ---------- Bot 历史订单与成交（查询，只读） ----------

/** 与后端 GET /api/orders 返回的 OrderView 保持一致（价格/数量为字符串）。 */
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

/** 与后端 GET /api/fills 返回的 FillView 保持一致。 */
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

export interface BotOrderList {
  orders: OrderView[];
  nextCursor: string;
}

export interface BotFillList {
  fills: FillView[];
  nextCursor: string;
}

export async function listBotOrders(user: string, status?: string, cursor?: string, limit = 50): Promise<BotOrderList> {
  const res = await request(`/api/orders?user=${encodeURIComponent(user)}&status=${encodeURIComponent(status ?? '')}&cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}`);
  return (await res.json()) as BotOrderList;
}

export async function listBotFills(user: string, orderId?: string, cursor?: string, limit = 50): Promise<BotFillList> {
  const res = await request(`/api/fills?user=${encodeURIComponent(user)}&order_id=${encodeURIComponent(orderId ?? '')}&cursor=${encodeURIComponent(cursor ?? '')}&limit=${limit}`);
  return (await res.json()) as BotFillList;
}
