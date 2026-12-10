import { StrictMode } from 'react'
import { render } from '@testing-library/react'
import { App } from '@/app/App'
import { createAppRouter } from '@/app/routes'
import type { FakeTb } from './fakeTb'

/** The whole app on a fake ThingsBoard, opened at `path`, under StrictMode as main.tsx renders it. */
export function renderApp(tb: FakeTb, path = '/', opts: { theme?: 'light' | 'dark' } = {}) {
  const router = createAppRouter({ theme: opts.theme, initialEntries: [path] })
  return render(
    <StrictMode>
      <App tb={tb} router={router} />
    </StrictMode>,
  )
}
