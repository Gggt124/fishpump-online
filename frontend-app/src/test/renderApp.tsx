import { StrictMode } from 'react'
import { render } from '@testing-library/react'
import { App } from '@/app/App'
import { createAppRouter } from '@/app/routes'
import type { Layout } from '@/app/layout'
import type { FakeTb } from './fakeTb'
import { setViewportWidth } from './setup'

/** A viewport width inside each layout's range (doc 1 section 11: <768 phone, 768-1023 narrow, >=1024 desk). */
const WIDTH: Record<Layout, number> = { phone: 390, narrow: 900, desk: 1280 }

/** The whole app on a fake ThingsBoard, opened at `path`, under StrictMode as main.tsx renders it.
 *  `layout` sets the viewport (useLayout follows it); the setup resets it after each test (doc 5 4.2). */
export function renderApp(tb: FakeTb, path = '/', opts: { theme?: 'light' | 'dark'; layout?: Layout } = {}) {
  if (opts.layout) setViewportWidth(WIDTH[opts.layout])
  const router = createAppRouter({ theme: opts.theme, initialEntries: [path] })
  return render(
    <StrictMode>
      <App tb={tb} router={router} />
    </StrictMode>,
  )
}
