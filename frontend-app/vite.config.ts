/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { configDefaults } from 'vitest/config'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { pwaOptions } from './src/pwa.ts'

// ThingsBoard for `npm run dev`. In production the app sits behind the same
// reverse proxy as ThingsBoard, so /api and /api/ws need no CORS (spec 9, 11).
const tb = process.env.FP_TB_URL ?? 'http://192.168.1.51:8080'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), VitePWA(pwaOptions)],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: true,
    proxy: {
      '/api/ws': {
        target: tb.replace(/^http/, 'ws'),
        ws: true,
        changeOrigin: true,
        // a ThingsBoard that drops the socket (a restarted board, the e2e mock) must never take the dev server down with it
        configure: (proxy) => {
          proxy.on('proxyReqWs', (_req, socket) => socket.on('error', () => {}))
          proxy.on('open', (socket) => socket.on('error', () => {}))
        },
      },
      '/api': { target: tb, changeOrigin: true },
    },
    fs: { allow: ['.', '../thingsboard'] },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    exclude: [...configDefaults.exclude, 'e2e/**'],
    testTimeout: 20_000,
    // too many jsdom workers at once makes Windows fail to start some of them
    maxWorkers: 4,
  },
})
