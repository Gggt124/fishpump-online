import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pwaOptions } from './pwa'

test('service worker caches only app files', () => {
  expect(pwaOptions.workbox?.runtimeCaching).toBeUndefined()
  expect(pwaOptions.workbox?.navigateFallbackDenylist?.some((r) => r.test('/api/ws'))).toBe(true)
  expect(pwaOptions.workbox?.navigateFallbackDenylist?.some((r) => r.test('/api/auth/login'))).toBe(true)
  const manifest = pwaOptions.manifest
  expect(manifest && manifest.lang).toBe('th')
})

test('/_ui is not in a production build', () => {
  const src = readFileSync(join(__dirname, 'app', 'routes.tsx'), 'utf8')
  // named once, and only inside the import.meta.env.DEV branch, so Vite drops it (and its lazy chunk) from the build
  expect(src.match(/'\/_ui'/g)).toHaveLength(1)
  expect(src).toMatch(/import\.meta\.env\.DEV\s*\?[\s\S]{0,120}'\/_ui'/)
  expect(src).toMatch(/import\('\.\/devUi'\)/)
  // the gallery is only ever loaded lazily: no static import anywhere in the text (also one split over lines)
  for (const f of [join(__dirname, 'main.tsx'), join(__dirname, 'app', 'routes.tsx')]) {
    const text = readFileSync(f, 'utf8')
    expect(text).not.toMatch(/from\s+['"]\.\/(app\/)?devUi/)
    expect(text).not.toMatch(/import\s+['"]\.\/(app\/)?devUi/)
  }
})
