import { useId, useRef, useState, type ReactNode } from 'react'
import { Dialog } from './Dialog'
import { IconButton } from './IconButton'
import { OverlayPortal } from './overlayLayer'
import { useFocusTrap, useScrollLock } from './useFocusTrap'

/** Doc 2 8.4. Slides in from the right, 480 wide, over a scrim. Esc, the scrim and the × close it. The save button
 *  goes in `footer`, at the end of the content. `dirty` asks first (doc 3 3.3). */
export function Drawer({ open, onClose, title, children, footer, dirty, save }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  dirty?: boolean
  /** With it, the dirty question also offers บันทึก: ok closes, a failure (or a rejection) stays open. The Drawer shows
   *  no error itself: the consumer shows the save error inside the content, as FormFrame's SaveBar does. */
  save?: () => Promise<{ ok: boolean }>
}) {
  if (!open) return null
  return <DrawerBody onClose={onClose} title={title} footer={footer} dirty={dirty} save={save}>{children}</DrawerBody>
}

function DrawerBody({ onClose, title, children, footer, dirty, save }: {
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  dirty?: boolean
  save?: () => Promise<{ ok: boolean }>
}) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  const doSave = async () => {
    if (!save || saving) return
    setSaving(true)
    try {
      let ok = false
      try {
        ok = (await save()).ok
      } catch {
        ok = false
      }
      setAsking(false)
      if (ok) onClose()
    } finally {
      setSaving(false)
    }
  }
  const requestClose = () => (dirty ? setAsking(true) : onClose())
  useFocusTrap(ref, true, requestClose)
  useScrollLock(true)
  return (
    <OverlayPortal>
      <div className="drwbg" onClick={requestClose} aria-hidden="true" />
      <div ref={ref} className="drw" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <div className="ih">
          <h2 id={id}>{title}</h2>
          <IconButton icon="close" label="ปิด" onClick={requestClose} />
        </div>
        <div className="ib2">
          {children}
          {footer && <div className="drwft">{footer}</div>}
        </div>
      </div>
      <Dialog
        open={asking}
        title="บันทึกที่แก้ไหม?"
        detail="ที่แก้ไว้ยังไม่ได้ส่งไปที่บอร์ด"
        confirm={save
          ? { label: 'บันทึก', variant: 'primary', onClick: doSave, busy: saving }
          : { label: 'ทิ้งที่แก้', variant: 'danger', onClick: () => { setAsking(false); onClose() } }}
        extra={save ? { label: 'ทิ้งที่แก้', onClick: () => { if (!saving) { setAsking(false); onClose() } } } : undefined}
        cancel={{ label: 'แก้ต่อ', onClick: () => { if (!saving) setAsking(false) } }}
      />
    </OverlayPortal>
  )
}
