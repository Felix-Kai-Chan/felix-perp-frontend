import { useMemo } from 'react';

export type AiWsConfig = { wsUrl: string };

function deriveWsUrl(): string {
  const explicit = (import.meta.env.VITE_AI_WS_URL as string | undefined)?.trim();
  if (explicit) return explicit;
  if (typeof window !== 'undefined') {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const port = (import.meta.env.VITE_AI_WS_PORT as string | undefined)?.trim() || '8095';
    return `${proto}//${window.location.hostname}:${port}/ws/chat`;
  }
  return 'ws://127.0.0.1:8095/ws/chat';
}

export const aiAssistantConfig: AiWsConfig = { wsUrl: deriveWsUrl() };

export function useAiAssistantConfig(): AiWsConfig {
  return useMemo(() => aiAssistantConfig, []);
}
