// One-click activation link copy for pending accounts (customers and technicians).
// Raw activation URLs are copied through the LAN-safe helper and never rendered in the DOM.
import { useRef, useState } from 'react'
import { copyText } from '@/lib/copyText'
import { failText, isAlreadyActive } from '@/shop/failText'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Note } from '@/ui/Note'

export interface InviteRecoveryState {
  id: string
  busy: boolean
  link: { url: string; ttlMs: number | null; copyFailed: boolean } | null
  problem: string | null
}

export const ALREADY_ACTIVE = 'บัญชีนี้เปิดใช้แล้ว ไม่ต้องส่งลิงก์อีก'

const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

/** Formats ThingsBoard activationLinkInfo ttlMs into readable Thai duration; null when unknown. */
export function formatInviteTtl(ttlMs: number | null): string | null {
  if (ttlMs === null || !Number.isFinite(ttlMs) || ttlMs <= 0) return null
  if (ttlMs < HOUR_MS) return `${Math.max(1, Math.round(ttlMs / 60_000))} นาที`
  if (ttlMs >= 2 * DAY_MS && ttlMs % DAY_MS === 0) return `${ttlMs / DAY_MS} วัน`
  if (ttlMs % HOUR_MS === 0) return `${ttlMs / HOUR_MS} ชั่วโมง`
  return `${Math.round(ttlMs / HOUR_MS)} ชั่วโมง`
}

export function inviteCopiedMessage(ttlMs: number | null): string {
  const ttl = formatInviteTtl(ttlMs)
  return ttl ? `คัดลอกลิงก์เชิญแล้ว · ใช้ได้ ${ttl}` : 'คัดลอกลิงก์เชิญแล้ว'
}

export function inviteCreatedNote(who: string, ttlMs: number | null): string {
  const ttl = formatInviteTtl(ttlMs)
  return `สร้างบัญชีแล้ว ส่งลิงก์นี้ให้${who}ตัวจริงเท่านั้น · ใช้ได้ครั้งเดียว${ttl ? ` (${ttl})` : ''}`
}

/** onCopied: raw URL was copied; onAlreadyActive: ThingsBoard says the account is active, so the list is out of date */
export function useInviteRecovery(onCopied: (message: string) => void, onAlreadyActive: () => void) {
  const tb = useTb()
  const [state, setState] = useState<InviteRecoveryState | null>(null)
  const working = useRef(false)

  const copyInvite = async (id: string) => {
    if (working.current) return
    working.current = true
    setState({ id, busy: true, link: null, problem: null })
    try {
      const info = await tb.activationLinkInfo(id)
      try {
        await copyText(info.url)
        setState(null)
        onCopied(inviteCopiedMessage(info.ttlMs))
      } catch {
        // Safari/iOS or HTTP LAN may block clipboard after an async fetch; keep link in memory for a direct second tap
        setState({ id, busy: false, link: { url: info.url, ttlMs: info.ttlMs, copyFailed: true }, problem: null })
      }
    } catch (e) {
      if (isAlreadyActive(e)) {
        setState({ id, busy: false, link: null, problem: ALREADY_ACTIVE })
        onAlreadyActive()
      } else {
        setState({ id, busy: false, link: null, problem: `ขอลิงก์เชิญไม่สำเร็จ ${failText(e)}` })
      }
    } finally {
      working.current = false
    }
  }

  const retryCopy = async () => {
    if (!state?.link) return
    const { url, ttlMs } = state.link
    try {
      await copyText(url)
      setState(null)
      onCopied(inviteCopiedMessage(ttlMs))
    } catch {
      setState({ ...state, link: { url, ttlMs, copyFailed: true } })
    }
  }

  const reset = () => setState(null)

  return { state, copyInvite, retryCopy, reset }
}

/** Renders fetch errors or the manual retry button when clipboard copy was refused; nothing for any other account. */
export function InviteRecoveryView({ state, id, label, onCopy, variant = 'primary' }: {
  state: InviteRecoveryState | null
  id: string
  /** what names the account on the retry button (its email, or the customer name) */
  label: string
  onCopy: () => void
  variant?: 'primary' | 'secondary'
}) {
  if (!state || state.id !== id) return null
  return (
    <div className="shop-stack">
      {state.problem && <Note level="bad">{state.problem}</Note>}
      {state.link?.copyFailed && (
        <div className="shop-stack">
          <Note level="warn">เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ กดปุ่มด้านล่างเพื่อคัดลอกอีกครั้ง</Note>
          <div>
            <Button variant={variant} size="sm" full={false} aria-label={`กดคัดลอกอีกครั้ง ${label}`} onClick={onCopy}>
              กดคัดลอกอีกครั้ง
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
