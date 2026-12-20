import { useId, useRef, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { useLayout } from '@/app/layout'
import { OverlayPortal } from './overlayLayer'
import { useFocusTrap, useScrollLock } from './useFocusTrap'
import { usePresence } from './usePresence'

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
  const ref = useRef<HTMLDivElement>(null)
  const { mounted, closing } = usePresence(open, phone ? 180 : 110, ref)
  if (!mounted) return null
  return (
    <SheetBody panelRef={ref} closing={closing} phone={phone} onClose={onClose} title={title} footer={footer}>
      {children}
    </SheetBody>
  )
}

function SheetBody({ panelRef, closing, phone, onClose, title, children, footer }: {
  panelRef: RefObject<HTMLDivElement | null>
  closing: boolean
  phone: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const id = useId()
  const startY = useRef<number | null>(null)
  useFocusTrap(panelRef, !closing, onClose)
  useScrollLock(!closing)

  const down = (e: PointerEvent) => {
    if (phone && !closing) startY.current = e.clientY
  }
  const up = (e: PointerEvent) => {
    const from = startY.current
    startY.current = null
    if (!closing && from !== null && e.clientY - from >= SWIPE) onClose()
  }

  return (
    <OverlayPortal>
      <div className="sheetbg" data-closing={closing ? '' : undefined} onClick={closing ? undefined : onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="sheet"
        role="dialog"
        aria-modal={closing ? undefined : 'true'}
        aria-hidden={closing ? 'true' : undefined}
        aria-labelledby={id}
        data-form={phone ? 'sheet' : 'dialog'}
        data-closing={closing ? '' : undefined}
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
