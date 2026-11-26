import { useEffect, useRef, type ReactNode } from 'react'

/** Bottom sheet dialog (board ข5, ข7). Escape or a tap on the dim area closes it. */
export function Sheet({ open, onClose, labelledBy, children }: {
  open: boolean
  onClose: () => void
  labelledBy: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // parents pass a new onClose every render; keep the latest without re-running the focus effect
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    const first = ref.current?.querySelector<HTMLElement>('button, a[href], input, [tabindex]:not([tabindex="-1"])')
    first?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  if (!open) return null
  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <span className="handle" aria-hidden="true" />
        {children}
      </div>
    </>
  )
}
