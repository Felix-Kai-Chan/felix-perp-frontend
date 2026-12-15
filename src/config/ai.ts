import { useMemo } from 'react';

export type AiWsConfig = { wsUrl: string };

function deriveWsUrl(): string {
  const explicit = (import.meta.env.VITE_AI_WS_URL as string | undefined)?.trim();
  if (explicit) return explicit;
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const port = (import.meta.env.VITE_AI_WS_PORT as string | undefined)?.trim() || '8095';
    // 直连 AI 服务；后端已放开 CORS（Access-Control-Allow-Origin: *），不依赖 Vite 代理。
    return `${proto}//${window.location.hostname}:${port}/ws/chat`;
  }
  return 'ws://127.0.0.1:8095/ws/chat';
}

export const aiAssistantConfig: AiWsConfig = { wsUrl: deriveWsUrl() };

export function useAiAssistantConfig(): AiWsConfig {
  return useMemo(() => aiAssistantConfig, []);
}
