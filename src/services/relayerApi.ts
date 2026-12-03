import { fetchWithFailover } from './apiClient';

export interface ContractAddrs {
  dex: string;
  mark_oracle: string;
  usdt: string;
  relayer: string;
}

export interface SettlementStats {
  pending: number;
  submitted: number;
  confirmed: number;
  failed: number;
  total: number;
}

export interface SettlementPage {
  settlements: SettlementJob[];
  nextCursor: string;
}

export interface RelayerInfo {
  chain_id: number;
  explorer: string;
  contracts: ContractAddrs;
  stats: SettlementStats;
}

export interface SettlementJob {
  fill_id: number;
  status: string;
  tx_hash: string;
  block_number?: number;
  price: string;
  qty: string;
  maker: string;
  taker: string;
  last_error?: string;
  updated_at: string;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetchWithFailover(path, { headers: { 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return (await res.json()) as T;
}

export const getRelayerInfo = () => getJson<RelayerInfo>('/api/relayer');

export async function listSettlements(limit = 50, cursor = ''): Promise<SettlementPage> {
  const p = new URLSearchParams({ limit: String(limit) });
  if (cursor) p.set('cursor', cursor);
  const data = await getJson<{ settlements: SettlementJob[] | null; next_cursor: string }>(`/api/settlements?${p}`);
  return { settlements: Array.isArray(data.settlements) ? data.settlements : [], nextCursor: data.next_cursor ?? '' };
}
