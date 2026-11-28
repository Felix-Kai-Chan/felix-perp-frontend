import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Go API listens on :8082 (see felix-perp-orderbook/config.yaml and
// LISTEN_ADDR). Dev traffic goes through the Vite proxy so the browser sees a
// single origin and no CORS is required at all.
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
        target: process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:8082',
        changeOrigin: false,
      },
    },
  },
});
