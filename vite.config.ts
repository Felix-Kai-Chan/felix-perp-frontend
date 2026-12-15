import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Backend target: the Sepolia settlement stack (bots' real backend) listens on
// :8081 and is co-located with the bridge/indexer that settle fills on-chain, so
// the UI reflects real settlement status (settled_at). The bare dev/e2e stack
// listens on :8082 but has NO settlement pipeline, hence defaults to :8081 here.
// Override with VITE_PROXY_TARGET when needed. Proxy keeps a single origin (no CORS).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: false,
    proxy: {
      // Realtime market-data service (CEX-style): REST klines + WS push on :8090.
      // These must be declared before the generic '/api' proxy below.
      '/api/v1/market': {
        target: process.env.VITE_MARKET_DATA_TARGET ?? 'http://127.0.0.1:8090',
        changeOrigin: false,
      },
      '/ws/market': {
        target: process.env.VITE_MARKET_DATA_WS_TARGET ?? 'ws://127.0.0.1:8090',
        ws: true,
        changeOrigin: false,
      },
      '/api': {
        target: process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:8081',
        changeOrigin: false,
      },
      // AI 助理：REST /healthz + WS /ws/chat 走 Vite 同源代理，避免跨域 CORS。
      '/healthz': {
        target: 'http://127.0.0.1:8095',
        changeOrigin: false,
      },
      '/ws/chat': {
        target: 'ws://127.0.0.1:8095',
        ws: true,
        changeOrigin: false,
      },
    },
  },
});
