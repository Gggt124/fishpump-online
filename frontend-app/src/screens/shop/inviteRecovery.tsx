// Sending the invite link again to an account that is still waiting (technicians and customers).
// When the mail cannot go, the activation link is copied through a LAN-safe helper and never printed as raw text on screen.
import { useRef, useState } from 'react'
import { copyText } from '@/lib/copyText'
import { failText, isAlreadyActive } from '@/shop/failText'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Note } from '@/ui/Note'
import { useToast } from '@/ui/Toast'

export interface InviteRecoveryState {
  id: string
  busy: boolean
  link: { url: string; copyFailed: boolean; copied: boolean } | null
  problem: string | null
}

export const ALREADY_ACTIVE = 'บัญชีนี้เปิดใช้แล้ว ไม่ต้องส่งลิงก์อีก'

/** onSent: the mail went; onAlreadyActive: ThingsBoard says the account is active, so the list is out of date */
export function useInviteRecovery(onSent: (message: string) => void, onAlreadyActive: () => void) {
  const tb = useTb()
  const toast = useToast()
  const [state, setState] = useState<InviteRecoveryState | null>(null)
  const sending = useRef(false)

  const resend = async (id: string, email: string) => {
    if (sending.current) return
    sending.current = true
    setState({ id, busy: true, link: null, problem: null })
    const active = () => {
      setState({ id, busy: false, link: null, problem: ALREADY_ACTIVE })
      onAlreadyActive()
    }
    try {
      await tb.resendInvite(email)
      setState(null)
      onSent(`ส่งลิงก์ไปที่ ${email} แล้ว`)
    } catch (e) {
      if (isAlreadyActive(e)) {
        active()
      } else {
        // the mail could not go: keep the activation link in memory for the copy button
        try {
          setState({ id, busy: false, link: { url: await tb.activationLink(id), copyFailed: false, copied: false }, problem: null })
        } catch (e2) {
          if (isAlreadyActive(e2)) active()
          else setState({ id, busy: false, link: null, problem: `ส่งลิงก์ไม่สำเร็จ ${failText(e2)}` })
        }
      }
    } finally {
      sending.current = false
    }
  }

  const copy = async () => {
    if (!state?.link) return
    try {
      await copyText(state.link.url)
      setState({ ...state, link: { ...state.link, copied: true, copyFailed: false } })
      toast.show('คัดลอกแล้ว', { level: 'done' })
    } catch {
      setState({ ...state, link: { ...state.link, copied: false, copyFailed: true } })
    }
  }

  const reset = () => setState(null)

  return { state, resend, copy, reset }
}

/** the problem or the copy action of the account with this id; nothing for any other account */
export function InviteRecoveryView({ state, id, who, label, onCopy, variant = 'primary' }: {
  state: InviteRecoveryState | null
  id: string
  /** "ช่าง" or "ลูกค้า" */
  who: string
  /** what names the account on the copy button (its email, or the customer name) */
  label: string
  onCopy: () => void
  variant?: 'primary' | 'secondary'
}) {
  if (!state || state.id !== id) return null
  return (
    <div className="shop-stack">
      {state.problem && <Note level="bad">{state.problem}</Note>}
      {state.link && (
        <div className="shop-stack">
          <Note level="warn">{`ระบบยังส่งอีเมลไม่ได้ ส่งลิงก์นี้ให้${who}เองทาง LINE`}</Note>
          <div>
            <Button variant={variant} size="sm" full={false} aria-label={`คัดลอกลิงก์เปิดบัญชี ${label}`} onClick={onCopy}>
              คัดลอกลิงก์เปิดบัญชี
            </Button>
          </div>
          {state.link.copyFailed && <Note level="warn">คัดลอกไม่สำเร็จ ลองกดคัดลอกอีกครั้ง</Note>}
          {state.link.copied && <Note level="info">คัดลอกลิงก์แล้ว</Note>}
        </div>
      )}
    </div>
  )
}
