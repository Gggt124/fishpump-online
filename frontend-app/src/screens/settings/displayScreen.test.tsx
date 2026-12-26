import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { createFakeNotify } from '@/test/fakeNotify'
import { createFakeTb, OWNER } from '@/test/fakeTb'
import { phrase } from '@/test/phrase'
import { renderApp } from '@/test/renderApp'
import { okSnapshot } from '@/test/snapshots'

describe('DisplayScreen mobile navStyle picker', () => {
  test('selecting navStyle saves to ThingsBoard and applies to .shell on phone (customer)', async () => {
    const tb = createFakeTb({ snapshots: { d1: okSnapshot(Date.now()) } })
    const u = userEvent.setup()
    const { container } = renderApp(tb, '/settings/display', { layout: 'phone', notify: createFakeNotify() })

    await screen.findByRole('heading', { level: 1, name: 'หน้าตาแอป' })
    expect(screen.getByRole('radio', { name: /แถบด้านล่าง/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText(phrase('มีผลกับแอปหลังเข้าสู่ระบบ หน้าเข้าสู่ระบบสลับธีมแยกได้'))).toBeInTheDocument()
    expect(screen.getByText(phrase('มีผลเมื่อเปิดบนมือถือเท่านั้น · เปลี่ยนแล้วเห็นผลทันที'))).toBeInTheDocument()

    await u.click(screen.getByRole('radio', { name: /แท็บด้านบน/ }))
    await waitFor(() => expect(tb.savedSettings.at(-1)?.fishpump).toMatchObject({ navStyle: 'top' }))
    expect(container.querySelector('.shell')).toHaveAttribute('data-nav', 'top')
    expect((await axe(container)).violations).toEqual([])
  })

  test('owner can change navStyle from /shop/settings/display', async () => {
    const tb = createFakeTb({ user: OWNER, snapshots: { d1: okSnapshot(Date.now()) } })
    const u = userEvent.setup()
    renderApp(tb, '/shop/settings/display', { layout: 'phone', notify: createFakeNotify() })

    await screen.findByRole('heading', { level: 1, name: 'หน้าตาแอป' })
    await u.click(screen.getByRole('radio', { name: /ปุ่มเมนู/ }))
    await waitFor(() => expect(tb.savedSettings.at(-1)?.fishpump).toMatchObject({ navStyle: 'drawer' }))
  })
})
