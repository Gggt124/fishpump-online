import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker, useLocation, useNavigate, type To } from 'react-router'
import { Dialog } from '@/ui/Dialog'

/** Plain data only (the board's settings are numbers, strings, booleans, arrays): JSON text is a structural deep-equal. */
const jsonSame = <T,>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b)

/** Doc 3 3.3. The edit copy of a form. While `dirty`, a new `saved` never overwrites it: `savedChanged` tells the
 *  page ("ค่าบนบอร์ดเพิ่งเปลี่ยน"), and `reset()` takes the latest saved. Everything is derived; nothing runs in an effect. */
export function useFormDraft<T extends object>(saved: T | null, same: (a: T, b: T) => boolean = jsonSame) {
  // `edit` is the user's copy, `base` is what `saved` was when the first edit began.
  const [state, setState] = useState<{ edit: T; base: T } | null>(null)
  // Settled: the board now equals the edit (the normal save path), so drop the edit. Adjusting state while rendering, no effect.
  if (state && saved && same(state.edit, saved)) setState(null)
  const dirty = !!saved && !!state && !same(state.edit, saved)
  const draft = dirty ? state!.edit : saved
  const savedChanged = dirty && !same(state!.base, saved!)
  const set = useCallback((patch: Partial<T>) => {
    if (!saved) return
    setState((s) => {
      const edit = { ...(s ? s.edit : saved), ...patch }
      return same(edit, saved) ? null : { edit, base: s ? s.base : saved }
    })
  }, [saved, same])
  const reset = useCallback(() => setState(null), [])
  return { draft, set, dirty, reset, savedChanged }
}

/** How many guards are mounted now; more than one is a dev error. */
let guards = 0
let dirtyCount = 0
let bypassUntil = 0

export function hasUnsavedChanges(): boolean {
  return dirtyCount > 0
}

/** Temporarily skip active useUnsavedGuard blockers (e.g. confirmed impersonation exit or auth_lost recovery). */
export function bypassUnsavedGuard(ms = 1000): void {
  bypassUntil = Date.now() + ms
}

/** What the guard gives the page: the Dialog to render, and `leave` for the page's own way out after a save. */
export interface UnsavedGuard {
  dialog: ReactNode
  /** "Saved, now leave": navigates past the guard. After a save ok the form is still `dirty` until the board's new
   *  value comes back over the WebSocket (doc 5 6.3), so a plain `navigate('..')` would ask "บันทึกที่แก้ไหม?". */
  leave: (to: To | number, options?: { state?: unknown }) => void
}

/** Leaving a dirty form by link, Back or menu asks first; closing the tab uses the browser's own prompt.
 *  The page renders `dialog`. A failed save keeps the page (its SaveBar shows the error).
 *  The page's own save (doc 3 3.2: save ok -> Toast -> back) leaves with `leave('..')` or `leave(-1)`, which never asks. */
export function useUnsavedGuard(dirty: boolean, save: () => Promise<{ ok: boolean }>): UnsavedGuard {
  const navigate = useNavigate()
  const { key } = useLocation()
  const dirtyNow = useRef(dirty)
  const leaving = useRef(false)
  useLayoutEffect(() => {
    dirtyNow.current = dirty
  }, [dirty])
  // a new location means the leave is done (or the page stayed mounted on a new address): guard again
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useLayoutEffect(() => {
    leaving.current = false
    clearTimeout(leaveTimer.current)
  }, [key])
  // leave(-1) with no page before never changes the location, so the bypass also ends by time
  useEffect(() => () => clearTimeout(leaveTimer.current), [])
  useEffect(() => {
    guards += 1
    if (import.meta.env.DEV && guards > 1) {
      console.error('useUnsavedGuard: only one form per router may guard leaving (doc 5 7), but a second one is mounted.')
    }
    return () => {
      guards -= 1
    }
  }, [])
  // a function blocker reads the refs when a navigation starts, so `leave` can skip it in the same tick
  const shouldBlock = useCallback(() => dirtyNow.current && !leaving.current && Date.now() >= bypassUntil, [])
  const blocker = useBlocker(shouldBlock)
  const leave = useCallback((to: To | number, options?: { state?: unknown }) => {
    leaving.current = true
    clearTimeout(leaveTimer.current)
    leaveTimer.current = setTimeout(() => { leaving.current = false }, 500)
    if (typeof to === 'number') void navigate(to)
    else void navigate(to, options)
  }, [navigate])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!dirty) return
    dirtyCount += 1
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      dirtyCount = Math.max(0, dirtyCount - 1)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [dirty])
  const blocked = blocker.state === 'blocked'
  const onSave = async () => {
    if (busy) return
    setBusy(true)
    try {
      let ok = false
      try {
        ok = (await save()).ok
      } catch {
        ok = false // a rejected save is a failed save
      }
      if (ok) blocker.proceed?.()
      else blocker.reset?.()
    } finally {
      setBusy(false)
    }
  }
  const dialog = (
    <Dialog
      open={blocked}
      title="บันทึกที่แก้ไหม?"
      detail="ที่แก้ไว้ยังไม่ได้ส่งไปที่บอร์ด"
      confirm={{ label: 'บันทึก', variant: 'primary', onClick: onSave, busy }}
      extra={{ label: 'ทิ้งที่แก้', onClick: () => { if (!busy) blocker.proceed?.() }, disabled: busy }}
      cancel={{ label: 'แก้ต่อ', onClick: () => { if (!busy) blocker.reset?.() }, disabled: busy }}
    />
  )
  return { dialog, leave }
}
