/**
 * 精度转换工具库（纯 BigInt，零浮点误差）。
 *
 * 约定：链下/后端的价格、数量为「整数按 1e8 缩放」（如 BTC 价格 50000.25 存为 "5000025000000"），
 * USDT 金额为 1e18（见 usd18）。表单让用户输入普通十进制，提交前用 parseUnits 转整数串，
 * 展示时用 formatUnits 精确除以精度。等价于 ethers 的 parseUnits/formatUnits，但不依赖 ethers。
 */

const pow10 = (n: number): bigint => 10n ** BigInt(n);

/**
 * 十进制字符串 → 整数 BigInt。例：`parseUnits("500.25", 8) === 50025000000n`。
 * 允许 "1"、"1."、"1.5"；不接受负数、科学计数法、超过精度的小数位。
 */
export function parseUnits(value: string, decimals = 8): bigint {
  const v = (value ?? '').trim();
  if (!/^\d+(\.\d*)?$/.test(v)) {
    throw new Error(`invalid decimal number: "${value}"`);
  }
  const [whole, fraction = ''] = v.split('.');
  if (fraction.length > decimals) {
    throw new Error(`too many decimal places: max ${decimals}`);
  }
  return BigInt(whole) * pow10(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0');
}

/** 同 parseUnits，但返回十进制整数字符串（直接用于传给后端 API）。 */
export function parseUnitsString(value: string, decimals = 8): string {
  return parseUnits(value, decimals).toString();
}

/**
 * 整数（字符串/BigInt）→ 精确十进制字符串（除以 10^decimals，无浮点误差）。
 * fractionDigits 控制展示的小数位（向左截断并从右补零）。例：
 * `formatUnits("10000000000", 8, 2) === "100.00"`。
 */
export function formatUnits(
  value: string | bigint,
  decimals = 8,
  fractionDigits = decimals,
): string {
  const raw = typeof value === 'bigint' ? value : BigInt((value ?? '0').trim() || '0');
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const unit = pow10(decimals);
  const whole = abs / unit;
  const fracFull = (abs % unit).toString().padStart(decimals, '0');
  const frac =
    fractionDigits > 0 ? fracFull.slice(0, fractionDigits).padEnd(fractionDigits, '0') : '';
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${wholeStr}${frac ? '.' + frac : ''}`;
}

/** 1e8 价格/数量的展示快捷法：`formatFixed8(x, 2)` === `formatUnits(x, 8, 2)`。 */
export function formatFixed8(value: string | bigint, fractionDigits = 2): string {
  return formatUnits(value, 8, fractionDigits);
}
