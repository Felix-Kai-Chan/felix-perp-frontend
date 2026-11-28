import { keccak_256 } from '@noble/hashes/sha3.js';
import {
  CHAIN_ID,
  EIP712_CANCEL_TYPES,
  EIP712_DOMAIN,
  EIP712_ORDER_TYPES,
  ORDER_TTL_SECONDS,
  TIF_CODE,
  type TradeConfig,
} from '../config/trade';
import type { TimeInForce } from './tradeApi';
import type { TypedDataPayload } from '../hooks/useWallet';

export type SignedOrderFields = {
  maker: string;
  taker: string;
  baseToken: string;
  quoteToken: string;
  isLong: boolean;
  price: string;
  qty: string;
  nonce: string;
  expiry: string;
  feeRate: string;
  timeInForce: number;
};

export function makeOrderTypedData(config: TradeConfig, message: SignedOrderFields): TypedDataPayload {
  return {
    domain: { ...EIP712_DOMAIN, chainId: CHAIN_ID, verifyingContract: config.verifyingContract },
    types: { EIP712Domain: [
      { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
      { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
    ], Order: [...EIP712_ORDER_TYPES.Order] },
    primaryType: 'Order',
    message,
  };
}

export function makeCancelTypedData(
  config: TradeConfig,
  maker: string,
  orderId: string,
  nonce: string,
  expiry: string,
): TypedDataPayload {
  const orderIdHash = `0x${Array.from(keccak_256(new TextEncoder().encode(orderId)), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  return {
    domain: { ...EIP712_DOMAIN, chainId: CHAIN_ID, verifyingContract: config.verifyingContract },
    types: { EIP712Domain: [
      { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
      { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
    ], CancelOrder: [...EIP712_CANCEL_TYPES.CancelOrder] },
    primaryType: 'CancelOrder',
    message: { maker, orderId: orderIdHash, nonce, expiry, chainId: String(config.chainId), verifyingContract: config.verifyingContract },
  };
}

export function randomNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return BigInt(`0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`).toString();
}

export function newOrderId(): string {
  return crypto.randomUUID();
}

export function orderExpiry(): number {
  return Math.floor(Date.now() / 1000) + ORDER_TTL_SECONDS;
}

export function parseFixed8(value: string): string {
  if (!/^\d+(\.\d{0,8})?$/.test(value.trim())) throw new Error('请输入最多 8 位小数的正数');
  const [whole, fraction = ''] = value.trim().split('.');
  const result = BigInt(whole) * 100_000_000n + BigInt(fraction.padEnd(8, '0') || '0');
  if (result <= 0n) throw new Error('价格和数量必须大于 0');
  return result.toString();
}

export function createOrderMessage(config: TradeConfig, maker: string, isLong: boolean, price: string, qty: string, tif: TimeInForce, nonce: string, expiry: number): SignedOrderFields {
  return { maker, taker: config.taker, baseToken: config.baseToken, quoteToken: config.quoteToken,
    isLong, price, qty, nonce, expiry: String(expiry), feeRate: config.feeRate, timeInForce: TIF_CODE[tif] };
}
