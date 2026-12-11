import { useId, useRef } from 'react'
import { useLayout } from '@/app/layout'
import { Button } from './Button'
import { Icon, type IconName } from './Icon'
import { OverlayPortal } from './overlayLayer'
import { useFocusTrap, useScrollLock } from './useFocusTrap'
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
  if (!open) return null
  return <DialogBody title={title} detail={detail} tone={tone} confirm={confirm} extra={extra} cancel={cancel} />
}

/** A disabled action says so with aria-disabled (never `disabled`, which would drop focus) and ignores presses. */
function press(a: { onClick: () => void; disabled?: boolean }) {
  return a.disabled ? { 'aria-disabled': true as const, onClick: () => {} } : { onClick: a.onClick }
}

function DialogBody({ title, detail, tone, confirm, extra, cancel }: {
  title: string
  detail?: string
  tone?: 'bad' | 'info'
  confirm: { label: string; variant: 'danger' | 'primary'; onClick: () => void; busy?: boolean; icon?: IconName; disabled?: boolean }
  extra?: { label: string; onClick: () => void; disabled?: boolean }
  cancel: { label?: string; onClick: () => void; disabled?: boolean }
}) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useFocusTrap(ref, true, cancel.disabled ? () => {} : cancel.onClick)
  useScrollLock(true)
  const look = tone ?? (confirm.variant === 'danger' ? 'bad' : 'info')
  const phone = useLayout() === 'phone'
  const yes = <Button key="yes" variant={confirm.variant} icon={confirm.icon} busy={confirm.busy} {...press(confirm)}>{confirm.label}</Button>
  const other = extra && <Button key="extra" variant="secondary" {...press(extra)}>{extra.label}</Button>
  const no = <Button key="no" variant="secondary" data-autofocus="" {...press(cancel)}>{cancel.label ?? 'ยกเลิก'}</Button>
  return (
    <OverlayPortal>
      <div className="modalbg" aria-hidden="true" />
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        aria-describedby={detail ? `${id}-d` : undefined}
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
