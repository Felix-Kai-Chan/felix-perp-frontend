/**
 * BTC-PERP 交易终端配置。
 *
 * 下单与撤单都需要 EIP-712 签名，签名载荷必须包含链上 DEX 的合约地址、
 * 代币地址与链 ID，且必须与后端签名验证（pkg/auth + pkg/signing）完全一致。
 * 这些值由后端运维配置（DEX_ADDR / USDT_ADDR / CHAIN_ID 等环境变量），
 * 前端仅通过 Vite 环境变量读取，绝不在前端自行编造合约地址。
 *
 * 缺少任何一项合约地址时，下单与撤单不可用，页面会展示不可用状态。
 */

export const TRADE_SYMBOL = 'BTC-PERP';

/** 统一杠杆（与后端保证金模块一致：固定 10 倍，前端只展示不调整）。 */
export const DEFAULT_LEVERAGE = 10;

/** Sepolia 链 ID，与后端签名验证保持一致。 */
export const CHAIN_ID = 11155111;

/** EIP-712 域（必须与合约 FelixPerpDEX 完全一致）。 */
export const EIP712_DOMAIN = {
  name: 'FelixPerpDEX',
  version: '1',
} as const;

/** EIP-712 Order 类型定义（与 Solidity Types.Order 字段顺序/类型一致）。 */
export const EIP712_ORDER_TYPES = {
  Order: [
    { name: 'maker', type: 'address' },
    { name: 'taker', type: 'address' },
    { name: 'baseToken', type: 'address' },
    { name: 'quoteToken', type: 'address' },
    { name: 'isLong', type: 'bool' },
    { name: 'price', type: 'uint256' },
    { name: 'qty', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
    { name: 'expiry', type: 'uint256' },
    { name: 'feeRate', type: 'uint256' },
    { name: 'timeInForce', type: 'uint8' },
  ],
} as const;

export const EIP712_CANCEL_TYPES = {
  CancelOrder: [
    { name: 'maker', type: 'address' },
    { name: 'orderId', type: 'bytes32' },
    { name: 'nonce', type: 'uint256' },
    { name: 'expiry', type: 'uint256' },
    { name: 'chainId', type: 'uint256' },
    { name: 'verifyingContract', type: 'address' },
  ],
} as const;

export const TIF_CODE = { GTC: 0, IOC: 1, FOK: 2 } as const;
export const ORDER_PRICE_MIN_1E8 = 5_000_000_000_000n;
export const ORDER_PRICE_MAX_1E8 = 15_000_000_000_000n;

/** 下单有效期（秒），由前端生成 nonce 与过期时间。 */
export const ORDER_TTL_SECONDS = 60 * 60;

export interface TradeConfig {
  chainId: number;
  verifyingContract: string;
  baseToken: string;
  quoteToken: string;
  taker: string;
  feeRate: string;
}

/**
 * 从环境变量加载交易合约配置。
 * 缺少任一地址时返回 null，此时下单/撤单按钮不可用并提示配置缺失。
 */
export function loadTradeConfig(): TradeConfig | null {
  const verifyingContract = import.meta.env.VITE_FELIX_DEX_ADDR;
  const baseToken = import.meta.env.VITE_FELIX_BASE_TOKEN_ADDR;
  const quoteToken = import.meta.env.VITE_FELIX_QUOTE_TOKEN_ADDR;
  const taker = (import.meta.env.VITE_FELIX_TAKER_ADDR ?? '').trim() || verifyingContract;
  const feeRate = (import.meta.env.VITE_FELIX_FEE_RATE ?? '').trim() || '0';

  if (!verifyingContract || !baseToken || !quoteToken) {
    return null;
  }

  return {
    chainId: CHAIN_ID,
    verifyingContract,
    baseToken,
    quoteToken,
    taker,
    feeRate,
  };
}
