import type { VitePWAOptions } from 'vite-plugin-pwa'

// The service worker keeps only the app's own files. Pond data (/api) is never
// cached, so an offline app never shows old values as if they were live.
export const pwaOptions: Partial<VitePWAOptions> = {
  registerType: 'autoUpdate',
  strategies: 'generateSW',
  includeAssets: ['koi.jpg', 'icons/icon.svg'],
  manifest: {
    name: 'fishpump',
    short_name: 'fishpump',
    description: 'ดูแลบ่อปลาคาร์ปของคุณ ได้จากทุกที่',
    lang: 'th',
    display: 'standalone',
    start_url: '/',
    background_color: '#edf1f0',
    theme_color: '#12423B',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/api/, /^\/notify/],
  },
}
