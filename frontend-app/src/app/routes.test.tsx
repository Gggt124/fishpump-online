import { render, screen } from '@testing-library/react'
import { createMemoryRouter, useBlocker } from 'react-router'
import { App } from '@/app/App'
import { RootLayout } from '@/app/routes'
import { createFakeTb } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'

test('useBlocker works under the app routes', () => {
  const Probe = () => {
    useBlocker(false)
    return <p>probe ok</p>
  }
  const router = createMemoryRouter(
    [{ element: <RootLayout />, children: [{ path: '/probe', element: <Probe /> }] }],
    { initialEntries: ['/probe'] },
  )
  render(<App tb={createFakeTb()} router={router} />)
  expect(screen.getByText('probe ok')).toBeInTheDocument()
})

test('a signed-out visit to /pond lands on the login page', async () => {
  renderApp(createFakeTb({ user: null }), '/pond')
  expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
})

test.each([['phone', false, false], ['narrow', true, false], ['desk', true, true]] as const)(
  'renderApp(…, { layout: %s }) puts the viewport in that layout (doc 5 4.2)',
  async (layout, narrowUp, deskUp) => {
    renderApp(createFakeTb({ user: null }), '/pond', { layout })
    expect(window.matchMedia('(min-width: 768px)').matches).toBe(narrowUp)
    expect(window.matchMedia('(min-width: 1024px)').matches).toBe(deskUp)
    expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
  },
)
