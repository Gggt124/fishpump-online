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
