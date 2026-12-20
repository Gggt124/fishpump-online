import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { OverlayPortal } from './overlayLayer'
import { useFocusTrap } from './useFocusTrap'
import { usePresence } from './usePresence'

/** Doc 2 8.3. The bell box: 316 wide, under `anchor`, its right edge on the anchor's. A press outside, or Esc, closes it. */
export function Popover({ open, onClose, anchor, title, children, footer }: {
  open: boolean
  onClose: () => void
  anchor: RefObject<HTMLElement | null>
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { mounted, closing } = usePresence(open, 110, ref)
  if (!mounted) return null
  return (
    <PopoverBody panelRef={ref} closing={closing} onClose={onClose} anchor={anchor} title={title} footer={footer}>
      {children}
    </PopoverBody>
  )
}

const GAP = 8
const EDGE = 8

function PopoverBody({ panelRef, closing, onClose, anchor, title, children, footer }: {
  panelRef: RefObject<HTMLDivElement | null>
  closing: boolean
  onClose: () => void
  anchor: RefObject<HTMLElement | null>
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  const id = useId()
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 0, right: EDGE })
  useFocusTrap(panelRef, !closing, onClose)

  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (!r) return
      setPos({ top: r.bottom + GAP, right: Math.max(EDGE, window.innerWidth - r.right) })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor])

  return (
    <OverlayPortal>
      <div className="popbg" data-closing={closing ? '' : undefined} onClick={closing ? undefined : onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="pop"
        role="dialog"
        aria-hidden={closing ? 'true' : undefined}
        aria-labelledby={id}
        data-closing={closing ? '' : undefined}
        style={pos}
        tabIndex={-1}
      >
        <h2 className="pophd" id={id}>{title}</h2>
        {children}
        {footer && <div className="popdiv" aria-hidden="true" />}
        {footer}
      </div>
    </OverlayPortal>
  )
}
