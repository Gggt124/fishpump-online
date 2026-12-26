import { useState, type ReactNode } from 'react'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { hasUnsavedChanges } from '@/app/unsaved'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Icon } from '@/ui/Icon'

export function useExitImpersonation(): { busy: boolean; requestExit: () => void; dialog: ReactNode } {
  const { impersonation, stopImpersonation } = useSession()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const performExit = async () => {
    if (busy) return
    setBusy(true)
    try {
      setConfirmOpen(false)
      await stopImpersonation({ navigateBack: true })
    } finally {
      setBusy(false)
    }
  }

  const requestExit = () => {
    if (!impersonation || busy) return
    if (hasUnsavedChanges()) {
      setConfirmOpen(true)
      return
    }
    void performExit()
  }

  const dialog = (
    <Dialog
      open={confirmOpen}
      title="มีค่าที่ยังไม่ได้บันทึก"
      detail="มีค่าที่ยังไม่ได้บันทึก ต้องการทิ้งที่แก้และกลับหน้าร้านไหม?"
      tone="bad"
      confirm={{ label: 'ทิ้งที่แก้และกลับหน้าร้าน', variant: 'danger', busy, onClick: () => void performExit() }}
      cancel={{ label: 'แก้ต่อ', disabled: busy, onClick: () => setConfirmOpen(false) }}
    />
  )

  return { busy, requestExit, dialog }
}

export function ImpersonationBar(): ReactNode {
  const { impersonation } = useSession()
  const layout = useLayout()
  const exit = useExitImpersonation()
  if (!impersonation) return null
  const text = layout === 'phone'
    ? `ในนาม ${impersonation.label}`
    : `กำลังเข้าใช้งานในนาม ${impersonation.label} (${impersonation.email})`
  return (
    <>
      <div className="imp-bar" role="region" aria-label="โหมดเข้าใช้งานในนามลูกค้า">
        <span className="imp-msg">
          <Icon name="user" size={18} style="line" />
          <span className="imp-txt">{text}</span>
        </span>
        <Button variant="secondary" size="sm" busy={exit.busy} onClick={exit.requestExit}>
          กลับหน้าร้าน
        </Button>
      </div>
      {exit.dialog}
    </>
  )
}
