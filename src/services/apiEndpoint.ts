/**
 * API 端点池与活跃端点状态。
 *
 * - 按环境变量顺序排列候选后端（至少一个："" 同源）。
 * - activeIndex 持久化到 localStorage；请求成功后粘性沿用该端点。
 * - 网络错误 / 超时 / 5xx 时标记该端点暂时不可用（默认 5 秒），自动切下一个。
 * - 任一端点成功后清空“下线”标记（乐观假设其他端点可能已恢复）。
 */
import { API_BASES } from '../config/api';

const STORAGE_KEY = 'felix.api.base';

let activeIndex = 0;
try {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw !== null) {
    const n = Number(raw);
    if (!Number.isNaN(n)) activeIndex = n;
  }
} catch { /* ignore */ }
activeIndex = Math.max(0, Math.min(activeIndex, API_BASES.length - 1));

const downUntil = new Map<number, number>(); // idx -> expiry ms

export function getActiveBaseIndex(): number { return activeIndex; }
export function getActiveBase(): string { return API_BASES[activeIndex]; }
export function getBases(): readonly string[] { return API_BASES; }
export function getBaseLabel(idx: number): string {
  const b = API_BASES[idx];
  return b ? b : '(同源 / Vite 代理)';
}
export function isBaseDown(idx: number): boolean {
  const exp = downUntil.get(idx);
  if (!exp) return false;
  if (Date.now() > exp) { downUntil.delete(idx); return false; }
  return true;
}
export function getHealthyBases(): number[] {
  return API_BASES.map((_, i) => i).filter((i) => !isBaseDown(i));
}
export function markBaseDown(idx: number, ttlMs = 5_000): void {
  downUntil.set(idx, Date.now() + ttlMs);
}
export function clearDownBases(): void { downUntil.clear(); }
export function setActiveBase(idx: number): void {
  const n = Math.max(0, Math.min(idx, API_BASES.length - 1));
  if (n !== activeIndex) { activeIndex = n; }
  try { localStorage.setItem(STORAGE_KEY, String(n)); } catch { /* ignore */ }
}
export function switchToNextBase(): number {
  const n = (activeIndex + 1) % API_BASES.length;
  setActiveBase(n);
  return n;
}

