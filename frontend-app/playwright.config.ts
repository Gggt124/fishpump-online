import { defineConfig } from '@playwright/test'

// Real-browser tests against a mock ThingsBoard (never the real one).
// Ports: mock 18080, Vite 5174 (5173 is the developer's own dev server).
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: [['list']],
  use: {
    channel: 'msedge',
    viewport: { width: 375, height: 812 },
    locale: 'th-TH',
    baseURL: 'http://localhost:5174',
  },
  webServer: [
    {
      command: 'node e2e/mock-tb/server.mjs',
      url: 'http://127.0.0.1:18080/__mock/health',
      reuseExistingServer: false,
    },
    {
      command: 'node e2e/dev-server.mjs', // Vite behind a forwarder that restarts it if it crashes (see the file)
      url: 'http://localhost:5174',
      env: { FP_TB_URL: 'http://127.0.0.1:18080', FP_E2E: '1' }, // FP_E2E: see customLogger in vite.config.ts
      reuseExistingServer: false,
    },
  ],
})
