import { useEffect, useSyncExternalStore } from 'react'

// How many Inspectors are open as a Drawer right now. DetailHost reads it so that one detail Drawer shows at a time.
let open = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** The Inspector calls this with `true` while it is a Drawer (below 1024). */
export function useRegisterInspectorDrawer(active: boolean) {
  useEffect(() => {
    if (!active) return
    open += 1
    emit()
    return () => {
      open -= 1
      emit()
    }
  }, [active])
}

export function useInspectorDrawerOpen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => open > 0,
    () => false,
  )
}
