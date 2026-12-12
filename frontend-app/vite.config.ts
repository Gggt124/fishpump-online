/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { configDefaults } from 'vitest/config'
import { createLogger, defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { pwaOptions } from './src/pwa.ts'

// ThingsBoard for `npm run dev`. In production the app sits behind the same
// reverse proxy as ThingsBoard, so /api and /api/ws need no CORS (spec 9, 11).
const tb = process.env.FP_TB_URL ?? 'http://192.168.1.51:8080'

// The e2e run (playwright.config.ts) points the proxy at a mock ThingsBoard that drops connections on purpose, and its browsers
// log console errors that Vite prints in the terminal too. Bursts of those error lines (proxied HTTP and WebSocket drops
// together) kill the dev server on this Windows machine with exit code 0xC0000409: repeatable without a browser, 3 of 8 runs
// of a 40-round drop test died with Vite logging on, 0 of 7 with `--logLevel silent`. So under FP_E2E, Vite prints no errors
// and no warnings (a broken page still fails its test). `npm run dev` is not touched.
const logger = createLogger()
const customLogger = process.env.FP_E2E === '1' ? { ...logger, error: () => {}, warn: () => {}, warnOnce: () => {} } : undefined

// https://vite.dev/config/
export default defineConfig({
  customLogger,
  plugins: [react(), tailwindcss(), VitePWA(pwaOptions)],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: true,
    proxy: {
      '/api/ws': { target: tb.replace(/^http/, 'ws'), ws: true, changeOrigin: true },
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
