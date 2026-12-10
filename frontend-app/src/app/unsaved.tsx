import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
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

/** Leaving a dirty form by link, Back or menu asks first; closing the tab uses the browser's own prompt.
 *  The page renders the returned Dialog. A failed save keeps the page (its SaveBar shows the error). */
export function useUnsavedGuard(dirty: boolean, save: () => Promise<{ ok: boolean }>): ReactNode {
  const blocker = useBlocker(dirty)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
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
  return (
    <Dialog
      open={blocked}
      title="บันทึกที่แก้ไหม?"
      detail="ที่แก้ไว้ยังไม่ได้ส่งไปที่บอร์ด"
      confirm={{ label: 'บันทึก', variant: 'primary', onClick: onSave, busy }}
      extra={{ label: 'ทิ้งที่แก้', onClick: () => { if (!busy) blocker.proceed?.() } }}
      cancel={{ label: 'แก้ต่อ', onClick: () => { if (!busy) blocker.reset?.() } }}
    />
  )
}
