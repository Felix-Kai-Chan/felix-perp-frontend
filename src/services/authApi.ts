import { keccak_256 } from '@noble/hashes/sha3.js';
import { fetchJson } from './apiClient';

export interface AuthStatus {
  required: boolean;
}
export interface NonceResponse {
  nonce: string;
  issued_at: string;
  chain_id: number;
}
export interface LoginResponse {
  token: string;
  address: string;
  expires_at: string;
}

/** EIP-55 校验和地址（与 go-ethereum common.Address.Hex() 一致）。 */
export function toChecksumAddress(addr: string): string {
  const body = addr.toLowerCase().replace(/^0x/, '');
  if (body.length !== 40) return addr;
  const hash = keccak_256(new TextEncoder().encode(body));
  let out = '0x';
  for (let i = 0; i < 40; i += 1) {
    const nibble = (hash[i >> 1] >> (i % 2 === 0 ? 4 : 0)) & 0x0f;
    out += nibble >= 8 ? body[i].toUpperCase() : body[i];
  }
  return out;
}

/** 与后端 auth.LoginMessage 完全一致的待签名消息。 */
export function loginMessage(address: string, chainId: number, nonce: string, issuedAt: string): string {
  return `FELIX PerpDEX\nSign in to read your account.\n\nAddress: ${address}\nNonce: ${nonce}\nIssued At: ${issuedAt}\nChain ID: ${chainId}`;
}

export async function getAuthStatus(): Promise<AuthStatus> {
  return fetchJson<AuthStatus>('/api/auth/status', { headers: { Accept: 'application/json' } });
}

export async function getNonce(): Promise<NonceResponse> {
  return fetchJson<NonceResponse>('/api/auth/nonce', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
}

export async function login(address: string, nonce: string, signature: string): Promise<LoginResponse> {
  return fetchJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address, nonce, signature }),
  });
}
