import { useId, useRef, type PointerEvent, type ReactNode } from 'react'
import { useLayout } from '@/app/layout'
import { OverlayPortal } from './overlayLayer'
import { useFocusTrap, useScrollLock } from './useFocusTrap'

/** Swipe down this far (px) on the handle to close. */
const SWIPE = 64

/** Doc 2 8.1. A bottom sheet on the phone; from 768 up (`!== 'phone'`) the same box is a 460 window in the middle,
 *  with no handle (doc 3 section 2). The shape comes from the root class in overlay.css; `data-form` only names it. */
export function Sheet({ open, onClose, title, children, footer }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const phone = useLayout() === 'phone'
  if (!open) return null
  return (
    <SheetBody phone={phone} onClose={onClose} title={title} footer={footer}>
      {children}
    </SheetBody>
  )
}

function SheetBody({ phone, onClose, title, children, footer }: {
  phone: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const startY = useRef<number | null>(null)
  useFocusTrap(ref, true, onClose)
  useScrollLock(true)

  const down = (e: PointerEvent) => {
    if (phone) startY.current = e.clientY
  }
  const up = (e: PointerEvent) => {
    const from = startY.current
    startY.current = null
    if (from !== null && e.clientY - from >= SWIPE) onClose()
  }

  return (
    <OverlayPortal>
      <div className="sheetbg" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        data-form={phone ? 'sheet' : 'dialog'}
        tabIndex={-1}
      >
        <div className="shhd" onPointerDown={down} onPointerUp={up} onPointerCancel={() => (startY.current = null)}>
          {phone && <div className="grab" aria-hidden="true" />}
          <h2 className="shd" id={id}>{title}</h2>
        </div>
        <div className="shb">{children}</div>
        {footer && <div className="shf">{footer}</div>}
      </div>
    </OverlayPortal>
  )
}
