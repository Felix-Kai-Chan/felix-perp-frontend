import { fetchJson } from './apiClient';

// /api/keepers/summary 响应结构
export interface KeeperProfitSummary {
  unit: string;
  range: { from_block: number; to_block: number };
  profit: {
    contract: string;
    keeper: string;
    total_reward: string;   // 1e18 wei
    count: number;
    by_keeper: Record<string, string>;
    last_block: number;
    latest_tx: string;
  };
  funding_settled?: {
    contract: string;
    by_user: Record<string, string>;
    count: number;
    last_block: number;
    latest_tx: string;
  } | null;
  error?: string;
}

// /api/keepers/liquidated 响应结构
export interface KeeperEvent {
  tx_hash: string;
  block_number: number;
  user: string;
  base: string;
  keeper: string;
  keeper_reward: string;  // 1e18 wei
  penalty: string;
  mark_price: string;
  is_long: boolean;
}

export interface KeeperLiquidatedResponse {
  unit: string;
  range: { from_block: number; to_block: number };
  events: KeeperEvent[];
}

export async function getKeeperSummary(params?: {
  keeper?: string;
  from_block?: string;
  to_block?: string;
}): Promise<KeeperProfitSummary> {
  const qs = new URLSearchParams();
  if (params?.keeper) qs.set('keeper', params.keeper);
  if (params?.from_block) qs.set('from_block', params.from_block);
  if (params?.to_block) qs.set('to_block', params.to_block);
  const path = `/api/keepers/summary${qs.toString() ? '?' + qs.toString() : ''}`;
  return fetchJson<KeeperProfitSummary>(path);
}

export async function getKeeperLiquidated(params?: {
  keeper?: string;
  user?: string;
  base?: string;
  limit?: number;
}): Promise<KeeperLiquidatedResponse> {
  const qs = new URLSearchParams();
  if (params?.keeper) qs.set('keeper', params.keeper);
  if (params?.user) qs.set('user', params.user);
  if (params?.base) qs.set('base', params.base);
  if (params?.limit !== undefined) qs.set('limit', String(params.limit));
  const path = `/api/keepers/liquidated${qs.toString() ? '?' + qs.toString() : ''}`;
  return fetchJson<KeeperLiquidatedResponse>(path);
}

export function formatWei1e18(wei: string | undefined): string {
  if (!wei || wei === '0') return '0';
  // 1e18 -> 显示 6 位小数（最多），避免过长
  const num = BigInt(wei);
  const neg = num < 0n;
  const abs = neg ? -num : num;
  const whole = abs / 10n ** 18n;
  const frac = abs % 10n ** 18n;
  const fracStr = String(frac).padStart(18, '0').replace(/0+$/, '');
  return `${neg ? '-' : ''}${whole}.${fracStr || '0'}`;
}
