/**
 * Display-only formatting helpers for market quotes.
 *
 * Everything here is pure string manipulation: no float arithmetic, so the
 * exact decimal value returned by the backend is never silently re-rounded.
 */

export function trimDecimal(raw: string | undefined | null, maxFraction = 8): string {
  if (raw === undefined || raw === null) {
    return '';
  }
  const value = String(raw).trim();
  if (!value) {
    return '';
  }
  if (!value.includes('.')) {
    return value;
  }
  const [intPart, fracRaw] = value.split('.');
  const frac = fracRaw.slice(0, maxFraction).replace(/0+$/, '');
  return frac ? `${intPart}.${frac}` : intPart;
}

export function formatSignedPercent(raw: string | undefined | null): string {
  const trimmed = trimDecimal(raw, 2);
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('-')) {
    return `${trimmed}%`;
  }
  return `+${trimmed}%`;
}

export type ChangeDirection = 'up' | 'down' | 'flat';

export function changeDirection(raw: string | undefined | null): ChangeDirection {
  const value = (raw ?? '').trim();
  if (value.startsWith('-')) {
    return 'down';
  }
  if (value && !/^0*(\.0*)?$/.test(value)) {
    return 'up';
  }
  return 'flat';
}

/** Groups the integer part with separators and drops the fractional part. */
export function formatCompactVolume(raw: string | undefined | null): string {
  const value = (raw ?? '').trim();
  if (!value) {
    return '';
  }
  const intPart = value.split('.')[0];
  const negative = intPart.startsWith('-');
  const digits = negative ? intPart.slice(1) : intPart;
  if (!/^\d+$/.test(digits)) {
    return value;
  }
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return negative ? `-${grouped}` : grouped;
}

export function formatTimestamp(ms: number | undefined | null): string {
  if (!ms || ms <= 0) {
    return '';
  }
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  // 同一时刻的两种时区：标准时区(UTC) 与 东八区(UTC+8)，与访客本地时区无关。
  const hhmmss = (offsetHours: number) => {
    const shifted = new Date(date.getTime() + offsetHours * 3_600_000);
    return `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`;
  };
  return `${hhmmss(0)} UTC · ${hhmmss(8)} UTC+8`;
}

export function isQuoteUsable(quote: { price?: string; stale?: boolean; configured?: boolean } | undefined): boolean {
  if (!quote) {
    return false;
  }
  if (quote.configured === false) {
    return false;
  }
  return Boolean(quote.price) && !quote.stale;
}
