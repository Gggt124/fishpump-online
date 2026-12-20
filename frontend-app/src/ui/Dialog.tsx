import { useId, useRef, type RefObject } from 'react'
import { useLayout } from '@/app/layout'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { OverlayPortal } from './overlayLayer'
import { useFocusTrap, useScrollLock } from './useFocusTrap'
import { usePresence } from './usePresence'
import { Phrases } from './Phrases'

/** Doc 2 8.2. For what cannot be undone, and for being signed out. First focus is on cancel, so a stray Enter
 *  never confirms. Esc is cancel; the dark backdrop does nothing.
 *  `extra` is an optional plain button between confirm and cancel (the leave prompt's ทิ้งที่แก้); still one primary. */
export function Dialog({ open, title, detail, tone, confirm, extra, cancel }: {
  open: boolean
  title: string
  detail?: string
  tone?: 'bad' | 'info'
  confirm: { label: string; variant: 'danger' | 'primary'; onClick: () => void; busy?: boolean; icon?: IconName; disabled?: boolean }
  extra?: { label: string; onClick: () => void; disabled?: boolean }
  cancel: { label?: string; onClick: () => void; disabled?: boolean }
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { mounted, closing } = usePresence(open, 110, ref)
  if (!mounted) return null
  return (
    <DialogBody panelRef={ref} closing={closing} title={title} detail={detail} tone={tone} confirm={confirm} extra={extra} cancel={cancel} />
  )
}

/** A disabled action says so with aria-disabled (never `disabled`, which would drop focus) and ignores presses. */
function press(a: { onClick: () => void; disabled?: boolean }) {
  return a.disabled ? { 'aria-disabled': true as const, onClick: () => {} } : { onClick: a.onClick }
}

function DialogBody({ panelRef, closing, title, detail, tone, confirm, extra, cancel }: {
  panelRef: RefObject<HTMLDivElement | null>
  closing: boolean
  title: string
  detail?: string
  tone?: 'bad' | 'info'
  confirm: { label: string; variant: 'danger' | 'primary'; onClick: () => void; busy?: boolean; icon?: IconName; disabled?: boolean }
  extra?: { label: string; onClick: () => void; disabled?: boolean }
  cancel: { label?: string; onClick: () => void; disabled?: boolean }
}) {
  const id = useId()
  useFocusTrap(panelRef, !closing, cancel.disabled ? () => {} : cancel.onClick)
  useScrollLock(!closing)
  const look = tone ?? (confirm.variant === 'danger' ? 'bad' : 'info')
  const phone = useLayout() === 'phone'
  const yes = <Button key="yes" variant={confirm.variant} icon={confirm.icon} busy={confirm.busy} {...press(confirm)}>{confirm.label}</Button>
  const other = extra && <Button key="extra" variant="secondary" {...press(extra)}>{extra.label}</Button>
  const no = <Button key="no" variant="secondary" data-autofocus="" {...press(cancel)}>{cancel.label ?? 'ยกเลิก'}</Button>
  return (
    <OverlayPortal>
      <div className="modalbg" data-closing={closing ? '' : undefined} aria-hidden="true" />
      <div
        ref={panelRef}
        className="modal"
        role="dialog"
        aria-modal={closing ? undefined : 'true'}
        aria-hidden={closing ? 'true' : undefined}
        aria-labelledby={id}
        aria-describedby={detail ? `${id}-d` : undefined}
        data-closing={closing ? '' : undefined}
        tabIndex={-1}
      >
        <span className={`micon ${look === 'bad' ? 't-bad' : 't-blue'}`}>
          <Icon name={look === 'bad' ? 'bad' : 'info'} size={28} style="duo" />
        </span>
        <h2 className="mtitle" id={id}><Phrases text={title} /></h2>
        {detail && <p className="mdetail" id={`${id}-d`}><Phrases text={detail} /></p>}
        {/* the DOM follows what is seen, so Tab does too: phone top to bottom confirm, extra, cancel; computer left to
            right cancel, extra, confirm */}
        <div className="mbtns">{phone ? [yes, other, no] : [no, other, yes]}</div>
      </div>
    </OverlayPortal>
  )
}
