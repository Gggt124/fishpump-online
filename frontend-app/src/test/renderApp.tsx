import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from '@/App'
import type { FakeTb } from './fakeTb'

/** The whole app on a fake ThingsBoard, opened at `path`. */
export function renderApp(tb: FakeTb, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App tb={tb} />
    </MemoryRouter>,
  )
}
