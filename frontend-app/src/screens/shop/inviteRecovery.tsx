// Sending the invite link again to an account that is still waiting (technicians on จ8, customers on จ3/จ6).
// When the mail cannot go, the activation link itself is the way left: shown to copy, or to select by hand.
import { useRef, useState } from 'react'
import { failText, isAlreadyActive } from '@/shop/failText'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/legacy/Button'
import { Note } from './parts'
import { copyText } from '@/lib/copyText'

export interface InviteRecoveryState {
  id: string
  busy: boolean
  link: { url: string; manual: boolean; copied: boolean } | null
  problem: string | null
}

export const ALREADY_ACTIVE = 'บัญชีนี้เปิดใช้แล้ว ไม่ต้องส่งลิงก์อีก'

/** onSent: the mail went; onAlreadyActive: ThingsBoard says the account is active, so the list is out of date */
export function useInviteRecovery(onSent: (message: string) => void, onAlreadyActive: () => void) {
  const tb = useTb()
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
        // the mail could not go: the link itself is the way left
        try {
          setState({ id, busy: false, link: { url: await tb.activationLink(id), manual: false, copied: false }, problem: null })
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
      setState({ ...state, link: { ...state.link, copied: true, manual: false } })
    } catch {
      setState({ ...state, link: { ...state.link, copied: false, manual: true } })
    }
  }

  return { state, resend, copy }
}

/** the problem or the link of the account with this id; nothing for any other account */
export function InviteRecoveryView({ state, id, who, label, onCopy }: {
  state: InviteRecoveryState | null
  id: string
  /** "ช่าง" or "ลูกค้า" */
  who: string
  /** what names the account on the copy button (its email, or the customer name) */
  label: string
  onCopy: () => void
}) {
  if (!state || state.id !== id) return null
  return (
    <>
      {state.problem && <Note level="bad" alert text={state.problem} />}
      {state.link && (
        <div className="inv">
          <Note level="warn" icon="mail" text={`ระบบยังส่งอีเมลไม่ได้ ส่งลิงก์นี้ให้${who}เองทาง LINE`} />
          {state.link.manual && <input className="inp" readOnly value={state.link.url} aria-label="ลิงก์เปิดบัญชี" onFocus={(e) => e.currentTarget.select()} />}
          <Button variant="primary" small aria-label={`คัดลอกลิงก์เปิดบัญชี ${label}`} onClick={onCopy}>คัดลอกลิงก์เปิดบัญชี</Button>
          {state.link.copied && <Note level="ok" icon="check" text="คัดลอกลิงก์แล้ว" />}
        </div>
      )}
    </>
  )
}
