import { screen, waitFor } from '@testing-library/react'
import { createFakeTb, makeSnapshot, OWNER, type FakeTb } from '@/test/fakeTb'
import { renderApp } from '@/test/renderApp'
import { RolesScreen } from './RolesScreen'

function setup(): FakeTb {
  const tb = createFakeTb({
    user: OWNER,
    ponds: [{ id: 'd1', name: 'fishpump-aa', label: 'บ่อหน้าบ้าน' }],
    snapshots: { d1: makeSnapshot({ telemetry: { relay1_on: true }, server: { active: true } }, Date.now()) },
  })
  tb.shopProfileValue = { name: 'ร้านปลาสวย', phone: '02-000-0000', server: 'fish.example.com' }
  return tb
}

test('archived roles route redirects to /shop/settings while RolesScreen stays available for restore', async () => {
  const r = renderApp(setup(), '/shop/settings/roles', { layout: 'desk' })
  await waitFor(() => expect(r.router.state.location.pathname).toBe('/shop/settings'))
  expect(screen.queryByRole('heading', { name: 'ใครทำอะไรได้บ้าง' })).toBeNull()
  expect(screen.queryByRole('table', { name: 'สิทธิ์ของแต่ละคน' })).toBeNull()
  expect(typeof RolesScreen).toBe('function')
})
