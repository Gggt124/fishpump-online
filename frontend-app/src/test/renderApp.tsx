import { StrictMode } from 'react'
import { render } from '@testing-library/react'
import { App } from '@/app/App'
import { createAppRouter } from '@/app/routes'
import type { Layout } from '@/app/layout'
import { createFakeNotify, type FakeNotify } from './fakeNotify'
import type { FakeTb } from './fakeTb'
import { setViewportWidth } from './setup'

/** A viewport width inside each layout's range (doc 1 section 11: <768 phone, 768-1023 narrow, >=1024 desk). */
const WIDTH: Record<Layout, number> = { phone: 390, narrow: 900, desk: 1280 }

/** The whole app on a fake ThingsBoard, opened at `path`, under StrictMode as main.tsx renders it.
 *  `layout` sets the viewport (useLayout follows it); the setup resets it after each test (doc 5 4.2).
 *  The router comes back too, so a test can read where the app went. */
export function renderApp(
  tb: FakeTb,
  path = '/',
  opts: { theme?: 'light' | 'dark'; layout?: Layout; notify?: FakeNotify } = {},
) {
  if (opts.layout) setViewportWidth(WIDTH[opts.layout])
  const router = createAppRouter({ theme: opts.theme, initialEntries: [path] })
  const notify = opts.notify ?? createFakeNotify()
  const view = render(
    <StrictMode>
      <App tb={tb} notify={notify} router={router} />
    </StrictMode>,
  )
  return { ...view, router, notify }
}
