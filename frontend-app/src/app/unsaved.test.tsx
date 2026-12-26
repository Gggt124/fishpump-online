import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, Outlet, RouterProvider, useNavigate } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { useFormDraft, useUnsavedGuard } from './unsaved'

function Page({ dirty, save }: { dirty: boolean; save: () => Promise<{ ok: boolean }> }) {
  const { dialog } = useUnsavedGuard(dirty, save)
  const navigate = useNavigate()
  return (
    <div>
      <Link to="/other">ไปหน้าอื่น</Link>
      <button onClick={() => navigate(-1)}>ย้อน</button>
      {dialog}
    </div>
  )
}

function setup(dirty: boolean, save: () => Promise<{ ok: boolean }> = async () => ({ ok: true }), back = false) {
  const router = createMemoryRouter(
    [
      { path: '/prev', element: <p>หน้าก่อน</p> },
      { path: '/form', element: <Page dirty={dirty} save={save} /> },
      { path: '/other', element: <p>หน้าอื่น</p> },
    ],
    back ? { initialEntries: ['/prev', '/form'], initialIndex: 1 } : { initialEntries: ['/form'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('useUnsavedGuard', () => {
  it('clean form leaves without asking', async () => {
    setup(false)
    await userEvent.setup().click(screen.getByText('ไปหน้าอื่น'))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('dirty form asks on link click', async () => {
    setup(true)
    await userEvent.setup().click(screen.getByText('ไปหน้าอื่น'))
    const d = await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })
    expect(d).toHaveAccessibleDescription('ที่แก้ไว้ยังไม่ได้ส่งไปที่บอร์ด')
    expect(screen.queryByText('หน้าอื่น')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'แก้ต่อ' }))
    for (const n of ['บันทึก', 'ทิ้งที่แก้', 'แก้ต่อ']) expect(screen.getByRole('button', { name: n })).toBeInTheDocument()
  })

  it('แก้ต่อ stays and keeps the draft', async () => {
    const router = setup(true)
    const user = userEvent.setup()
    await user.click(screen.getByText('ไปหน้าอื่น'))
    await user.click(await screen.findByRole('button', { name: 'แก้ต่อ' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.pathname).toBe('/form')
    // asking again still works: the block was reset, not lost
    await user.click(screen.getByText('ไปหน้าอื่น'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('ทิ้งที่แก้ leaves', async () => {
    const save = vi.fn()
    setup(true, save)
    const user = userEvent.setup()
    await user.click(screen.getByText('ไปหน้าอื่น'))
    await user.click(await screen.findByRole('button', { name: 'ทิ้งที่แก้' }))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('บันทึก saves then leaves; a failed save stays with the draft', async () => {
    const save = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true })
    const router = setup(true, save)
    const user = userEvent.setup()
    await user.click(screen.getByText('ไปหน้าอื่น'))
    await user.click(await screen.findByRole('button', { name: 'บันทึก' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location.pathname).toBe('/form')
    await user.click(screen.getByText('ไปหน้าอื่น'))
    await user.click(await screen.findByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('Back (navigate(-1)) is blocked the same way', async () => {
    const router = setup(true, async () => ({ ok: true }), true)
    const user = userEvent.setup()
    await user.click(screen.getByText('ย้อน'))
    expect(await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/form')
    await user.click(screen.getByRole('button', { name: 'ทิ้งที่แก้' }))
    expect(await screen.findByText('หน้าก่อน')).toBeInTheDocument()
  })

  it('a rejecting save stays on the page; ทิ้งที่แก้ and แก้ต่อ do nothing while a save is in flight', async () => {
    let fail!: (e: Error) => void
    const save = vi.fn(() => new Promise<{ ok: boolean }>((_, rej) => { fail = rej }))
    const router = setup(true, save)
    const user = userEvent.setup()
    await user.click(screen.getByText('ไปหน้าอื่น'))
    await user.click(await screen.findByRole('button', { name: 'บันทึก' }))
    await user.click(screen.getByRole('button', { name: 'ทิ้งที่แก้' }))
    await user.click(screen.getByRole('button', { name: 'แก้ต่อ' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/form')
    await act(async () => { fail(new Error('boom')) })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(router.state.location.pathname).toBe('/form')
  })

  it('a successful save that makes the form clean still lets the navigation through', async () => {
    function Saving() {
      const [dirty, setDirty] = useState(true)
      return <Page dirty={dirty} save={async () => { setDirty(false); return { ok: true } }} />
    }
    const router = createMemoryRouter(
      [{ path: '/form', element: <Saving /> }, { path: '/other', element: <p>หน้าอื่น</p> }],
      { initialEntries: ['/form'] },
    )
    render(<RouterProvider router={router} />)
    const user = userEvent.setup()
    await user.click(screen.getByText('ไปหน้าอื่น'))
    await user.click(await screen.findByRole('button', { name: 'บันทึก' }))
    expect(await screen.findByText('หน้าอื่น')).toBeInTheDocument()
  })

  // doc 3 3.2: save ok -> Toast -> back to the parent. The board's new value comes back over the WebSocket later, so the
  // form is still dirty when the page leaves; leave() goes past the guard without asking.
  function SavedPage({ to, save }: { to: string | number; save: () => Promise<{ ok: boolean }> }) {
    const { dialog, leave } = useUnsavedGuard(true, async () => ({ ok: true }))
    return (
      <div>
        <button onClick={async () => { if ((await save()).ok) leave(to) }}>บันทึกลงบอร์ด</button>
        <Link to="/other">ไปหน้าอื่น</Link>
        {dialog}
      </div>
    )
  }
  function savedSetup(to: string | number, save: () => Promise<{ ok: boolean }> = async () => ({ ok: true })) {
    const router = createMemoryRouter(
      [
        {
          path: '/p',
          element: <Outlet />,
          children: [
            { index: true, element: <p>หน้าแม่</p> },
            { path: 'edit', element: <SavedPage to={to} save={save} /> },
          ],
        },
        { path: '/other', element: <p>หน้าอื่น</p> },
      ],
      { initialEntries: ['/p', '/p/edit'], initialIndex: 1 },
    )
    render(<RouterProvider router={router} />)
    return router
  }

  it("after the page's own save, leave('..') goes to the parent without asking, while still dirty", async () => {
    const router = savedSetup('..')
    await userEvent.setup().click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
    expect(await screen.findByText('หน้าแม่')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.pathname).toBe('/p')
  })

  it('leave(-1) goes back without asking', async () => {
    const router = savedSetup(-1)
    await userEvent.setup().click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
    expect(await screen.findByText('หน้าแม่')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.pathname).toBe('/p')
  })

  it('a failed save does not leave, and other ways out still ask', async () => {
    const router = savedSetup('..', async () => ({ ok: false }))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'บันทึกลงบอร์ด' }))
    expect(router.state.location.pathname).toBe('/p/edit')
    await user.click(screen.getByText('ไปหน้าอื่น'))
    expect(await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeInTheDocument()
  })

  it('leave(-1) with no page before: the next unsaved leave still asks', async () => {
    let doLeave!: (to: number) => void
    function P() {
      const { dialog, leave } = useUnsavedGuard(true, async () => ({ ok: true }))
      doLeave = leave
      return <div><Link to="/other">ไปหน้าอื่น</Link>{dialog}</div>
    }
    const router = createMemoryRouter(
      [{ path: '/form', element: <P /> }, { path: '/other', element: <p>หน้าอื่น</p> }],
      { initialEntries: ['/form'] },
    )
    render(<RouterProvider router={router} />)
    act(() => doLeave(-1))
    // the location never changes, so the bypass ends by time (500 ms)
    await act(async () => { await new Promise((r) => setTimeout(r, 650)) })
    await userEvent.setup().click(screen.getByText('ไปหน้าอื่น'))
    expect(await screen.findByRole('dialog', { name: 'บันทึกที่แก้ไหม?' })).toBeInTheDocument()
  })

  it('two forms guarding at once is a dev error', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    function G() {
      useUnsavedGuard(true, async () => ({ ok: true }))
      return null
    }
    const router = createMemoryRouter([{ path: '/', element: <><G /><G /></> }])
    render(<RouterProvider router={router} />)
    expect(err.mock.calls.some((c) => String(c[0]).includes('one form per router'))).toBe(true)
    err.mockRestore()
  })

  it('while saving, แก้ต่อ and ทิ้งที่แก้ say they are unavailable', async () => {
    const save = vi.fn(() => new Promise<{ ok: boolean }>(() => {}))
    setup(true, save)
    const user = userEvent.setup()
    await user.click(screen.getByText('ไปหน้าอื่น'))
    await user.click(await screen.findByRole('button', { name: 'บันทึก' }))
    for (const n of ['แก้ต่อ', 'ทิ้งที่แก้']) {
      const b = screen.getByRole('button', { name: n })
      expect(b).toHaveAttribute('aria-disabled', 'true')
      expect(b).not.toBeDisabled()
      await user.click(b)
    }
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('beforeunload is set only while dirty', () => {
    const fire = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    const router = createMemoryRouter(
      [{ path: '/form', element: <Page dirty={false} save={async () => ({ ok: true })} /> }],
      { initialEntries: ['/form'] },
    )
    const clean = render(<RouterProvider router={router} />)
    expect(fire()).toBe(false)
    clean.unmount()
    const router2 = createMemoryRouter(
      [{ path: '/form', element: <Page dirty save={async () => ({ ok: true })} /> }],
      { initialEntries: ['/form'] },
    )
    const dirty = render(<RouterProvider router={router2} />)
    expect(fire()).toBe(true)
    dirty.unmount()
    expect(fire()).toBe(false)
  })
})

describe('useFormDraft', () => {
  type V = { a: number; b: string }
  const v1: V = { a: 1, b: 'x' }

  it('follows saved while clean; set makes it dirty; reset returns', () => {
    const { result, rerender } = renderHook(({ s }) => useFormDraft<V>(s), { initialProps: { s: v1 as V | null } })
    expect(result.current.draft).toEqual(v1)
    expect(result.current.dirty).toBe(false)
    act(() => result.current.set({ a: 2 }))
    expect(result.current.draft).toEqual({ a: 2, b: 'x' })
    expect(result.current.dirty).toBe(true)
    act(() => result.current.set({ a: 1 }))
    expect(result.current.dirty).toBe(false)
    rerender({ s: { a: 5, b: 'y' } })
    expect(result.current.draft).toEqual({ a: 5, b: 'y' })
    expect(result.current.savedChanged).toBe(false)
  })

  it('a board value that changes during editing keeps the draft and sets savedChanged', () => {
    const { result, rerender } = renderHook(({ s }) => useFormDraft<V>(s), { initialProps: { s: v1 as V | null } })
    act(() => result.current.set({ a: 2 }))
    rerender({ s: { a: 9, b: 'x' } })
    expect(result.current.draft).toEqual({ a: 2, b: 'x' })
    expect(result.current.dirty).toBe(true)
    expect(result.current.savedChanged).toBe(true)
    act(() => result.current.reset())
    expect(result.current.draft).toEqual({ a: 9, b: 'x' })
    expect(result.current.dirty).toBe(false)
    expect(result.current.savedChanged).toBe(false)
  })

  it('an equal saved object (new identity) is not a change; a custom same is used', () => {
    const { result, rerender } = renderHook(({ s }) => useFormDraft<V>(s, (x, y) => x.a === y.a), { initialProps: { s: v1 as V | null } })
    act(() => result.current.set({ a: 2 }))
    rerender({ s: { a: 1, b: 'zzz' } })
    expect(result.current.savedChanged).toBe(false)
    act(() => result.current.set({ b: 'q' }))
    expect(result.current.dirty).toBe(true)
  })

  it('once saved equals the edit, a later saved change is not a phantom unsaved state', () => {
    const { result, rerender } = renderHook(({ s }) => useFormDraft<V>(s), { initialProps: { s: v1 as V | null } })
    act(() => result.current.set({ a: 2 }))
    rerender({ s: { a: 2, b: 'x' } })
    expect(result.current.dirty).toBe(false)
    rerender({ s: { a: 7, b: 'x' } })
    expect(result.current.dirty).toBe(false)
    expect(result.current.draft).toEqual({ a: 7, b: 'x' })
    expect(result.current.savedChanged).toBe(false)
  })

  it('saved null: draft null, set does nothing', () => {
    const { result, rerender } = renderHook(({ s }) => useFormDraft<V>(s), { initialProps: { s: null as V | null } })
    expect(result.current.draft).toBeNull()
    act(() => result.current.set({ a: 2 }))
    expect(result.current.draft).toBeNull()
    expect(result.current.dirty).toBe(false)
    rerender({ s: v1 })
    expect(result.current.draft).toEqual(v1)
  })
})
