import { pwaOptions } from './pwa'

test('service worker caches only app files', () => {
  expect(pwaOptions.workbox?.runtimeCaching).toBeUndefined()
  expect(pwaOptions.workbox?.navigateFallbackDenylist?.some((r) => r.test('/api/ws'))).toBe(true)
  expect(pwaOptions.workbox?.navigateFallbackDenylist?.some((r) => r.test('/api/auth/login'))).toBe(true)
  const manifest = pwaOptions.manifest
  expect(manifest && manifest.lang).toBe('th')
})
