import { BotConfig, BotConfigPatch } from '../config/bots';
import { API_BASE } from '../config/api';

async function request(path: string, opts: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${API_BASE}${path}`, {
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
