// Customer detail view: profile, call/invite/reset actions, assigned ponds, and household access ("คนที่ดูบ่อได้").
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { qkRoot } from '@/app/queryKeys'
import { useOnline } from '@/app/useOnline'
import { lastSeenText, levelOf } from '@/domain/overview'
import type { Level } from '@/domain/pond'
import { failText } from '@/shop/failText'
import type { ShopPond } from '@/shop/useShopPonds'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Avatar } from '@/ui/Avatar'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Empty, Skeleton } from '@/ui/Feedback'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { useToast } from '@/ui/Toast'
import { InviteRecoveryView, useInviteRecovery } from './inviteRecovery'

export interface CustomerRow {
  customer: Customer
  /** null while the accounts are still being read */
  users: AppUser[] | null
  ponds: ShopPond[]
}

const LEVEL_ICON: Record<Level, IconName> = {
  bad: 'bad',
  warn: 'warn',
  off: 'cloudx',
  ok: 'ok',
}

const LEVEL_TONE: Record<Level, Tone> = {
  bad: 'bad',
  warn: 'warn',
  off: 'off',
  ok: 'guard',
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^0-9+*#]/g, '')}`
}

function isPendingSnapshot(p: ShopPond): boolean {
  return !p.view && !p.failed
}

function pondStatusLine(p: ShopPond, now: number): string {
  if (p.failed) return 'อ่านสถานะไม่ได้'
  if (!p.view) return 'กำลังอ่านสถานะ'
  if (p.view.level === 'off') return `ติดต่อไม่ได้ ${lastSeenText(p.lastSeen, now)}`
  if (p.view.level === 'ok') return 'ปกติ'
  return p.view.level === 'bad' ? p.view.title : p.view.detail
}

function lastLogin(users: AppUser[] | null): number | null {
  const ts = (users ?? []).map((u) => u.lastLoginTs).filter((t): t is number => t !== null)
  return ts.length ? Math.max(...ts) : null
}

function accountStatusText(users: AppUser[] | null, now: number): { text: string; tone?: 'warn' | 'ok' | 'muted' } {
  if (users === null) return { text: 'กำลังโหลดบัญชี…', tone: 'muted' }
  if (users.length === 0) return { text: 'ยังไม่มีบัญชี', tone: 'muted' }
  if (users.every((u) => !u.activated)) return { text: 'รอเปิดลิงก์เชิญ', tone: 'warn' }
  const ts = lastLogin(users)
  if (ts === null) return { text: 'ยังไม่เคยเข้าแอป', tone: 'muted' }
  return { text: `เข้าแอปล่าสุด ${lastSeenText(ts, now)}`, tone: 'ok' }
}

function userRoleText(u: AppUser, now: number): string {
  const role = u.role === 'family' ? 'คนในบ้าน' : 'เจ้าของบ่อ'
  const state = !u.activated
    ? 'รอเปิดลิงก์เชิญ'
    : u.lastLoginTs === null
      ? 'ยังไม่เคยเข้าแอป'
      : `เข้าแอปล่าสุด ${lastSeenText(u.lastLoginTs, now)}`
  return `${role} · ${state}`
}

export function CustomerDetailPanel({ customerId, rows, loading, error, onRetry, now, onInviteFamily }: {
  customerId: string
  rows: CustomerRow[]
  loading: boolean
  error: boolean
  onRetry: () => void
  now: number
  onInviteFamily: (customer: Customer) => void
}) {
  const online = useOnline()
  const navigate = useNavigate()
  const row = rows.find((r) => r.customer.id === customerId || r.users?.some((u) => u.id === customerId))

  const frameState: FrameState = error ? 'loadError' : loading ? 'loading' : !online ? 'phoneOffline' : 'ready'

  if (error || loading) {
    return (
      <DetailFrame title="ลูกค้า" backTo="/shop/customers" state={frameState} onRetry={onRetry}>
        {null}
      </DetailFrame>
    )
  }

  if (!row) {
    return (
      <DetailFrame title="ลูกค้า" backTo="/shop/customers" state={frameState}>
        <Empty
          icon="user"
          tone="off"
          title="ไม่พบลูกค้านี้"
          detail="เลือกลูกค้าจากรายการเพื่อดูรายละเอียด"
          action={{ label: 'กลับไปรายชื่อลูกค้า', onClick: () => navigate('/shop/customers') }}
        />
      </DetailFrame>
    )
  }

  return (
    <DetailFrame title={row.customer.title} backTo="/shop/customers" state={frameState}>
      <DetailBody key={row.customer.id} row={row} now={now} onInviteFamily={onInviteFamily} />
    </DetailFrame>
  )
}

function DetailBody({ row, now, onInviteFamily }: {
  row: CustomerRow
  now: number
  onInviteFamily: (customer: Customer) => void
}) {
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const [resetBusy, setResetBusy] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)

  const recovery = useInviteRecovery(
    (message) => toast.show(message, { level: 'done' }),
    () => void qc.invalidateQueries({ queryKey: qkRoot('customer-users') }),
  )

  const { customer, users, ponds } = row
  const primaryEmail = users?.[0]?.email ?? customer.email
  const contactLine = [customer.phone, primaryEmail].filter(Boolean).join(' · ') || 'ยังไม่มีข้อมูลติดต่อ'
  const status = accountStatusText(users, now)
  const activeUser = users?.find((u) => u.role !== 'family' && u.activated) ?? users?.find((u) => u.activated)
  const waitingOwner = activeUser
    ? undefined
    : (users?.find((u) => u.role !== 'family' && !u.activated) ?? users?.find((u) => !u.activated))

  const handleReset = async (email: string) => {
    if (resetBusy) return
    setResetBusy(true)
    setResetError(null)
    try {
      await tb.requestReset(email)
      toast.show(`ส่งลิงก์ตั้งรหัสไปที่ ${email} แล้ว`, { level: 'done' })
    } catch (e) {
      setResetError(`ส่งลิงก์ตั้งรหัสไม่สำเร็จ ${failText(e)}`)
    } finally {
      setResetBusy(false)
    }
  }

  return (
    <div className="shop-stack">
      <Card>
        <div className="shop-cust-head">
          <span className="shop-cust-av">
            <Avatar name={customer.title} />
          </span>
          <div className="shop-cell-stack">
            <b className="shop-cust-name">{customer.title}</b>
            <span className="shop-cell-sub num">{contactLine}</span>
            <span className={status.tone === 'warn' ? 'shop-val-warn' : status.tone === 'ok' ? 'shop-val-ok' : 'shop-val-stale'}>
              {status.text}
            </span>
          </div>
        </div>
      </Card>

      <div className="shop-cust-acts">
        {customer.phone ? (
          <a className="btn btns" href={telHref(customer.phone)}>
            <Icon name="phone" size={20} style="line" />
            โทร
          </a>
        ) : (
          <Button variant="secondary" icon="phone" disabled>
            โทร
          </Button>
        )}
        {waitingOwner ? (
          <Button
            variant="secondary"
            icon="mail"
            busy={recovery.state?.id === waitingOwner.id && recovery.state.busy}
            busyText="กำลังส่ง…"
            onClick={() => void recovery.resend(waitingOwner.id, waitingOwner.email)}
          >
            ส่งลิงก์อีกครั้ง
          </Button>
        ) : activeUser ? (
          <Button
            variant="secondary"
            icon="mail"
            busy={resetBusy}
            busyText="กำลังส่ง…"
            onClick={() => void handleReset(activeUser.email)}
          >
            ส่งลิงก์ตั้งรหัสใหม่
          </Button>
        ) : (
          <Button variant="secondary" icon="mail" disabled>
            ส่งลิงก์อีกครั้ง
          </Button>
        )}
      </div>

      {waitingOwner && (
        <InviteRecoveryView
          state={recovery.state}
          id={waitingOwner.id}
          who="ลูกค้า"
          label={customer.title}
          onCopy={() => void recovery.copy()}
        />
      )}
      {resetError && <Note level="bad">{resetError}</Note>}

      <section aria-label={`บ่อของลูกค้า ${customer.title}`}>
        <SectionHeader title={`บ่อของลูกค้า · ${ponds.length}`} />
        {ponds.length === 0 ? (
          <Note level="info">ยังไม่มีบ่อ</Note>
        ) : (
          <List>
            {ponds.map((p) => {
              const pending = isPendingSnapshot(p)
              const lvl = levelOf(p)
              const icon: IconName = pending ? 'clock' : LEVEL_ICON[lvl]
              const tone: Tone = pending ? 'off' : LEVEL_TONE[lvl]
              const temp = p.view?.temp.value
              return (
                <ListRow
                  key={p.id}
                  icon={icon}
                  tone={tone}
                  lit={tone !== 'off'}
                  title={p.name}
                  detail={pondStatusLine(p, now)}
                  trailing={
                    <span className="shop-pond-vals">
                      {temp !== null && temp !== undefined && <b className="num">{`${temp.toFixed(1)}°`}</b>}
                      <Icon name="right" size={16} />
                    </span>
                  }
                  onClick={() => navigate(`/shop/pond/${p.id}`)}
                />
              )
            })}
          </List>
        )}
      </section>

      <section aria-label={`คนที่ดูบ่อได้ ${customer.title}`}>
        <SectionHeader
          title="คนที่ดูบ่อได้"
          action={{ label: 'เชิญคนในบ้าน', icon: 'userplus', onClick: () => onInviteFamily(customer) }}
        />
        {users === null ? (
          <div className="shop-stack" aria-busy="true">
            <Skeleton w="100%" h={56} r={14} />
          </div>
        ) : users.length === 0 ? (
          <Note level="info">ยังไม่มีบัญชีผู้ใช้</Note>
        ) : (
          <div className="lst">
            {users.map((u) => {
              const displayName = u.firstName || u.email
              const pending = !u.activated
              return (
                <div className="row" key={u.id}>
                  <Avatar name={displayName} size={32} />
                  <span className="rtx">
                    <span className="rt">{displayName}</span>
                    <span className="rd">{userRoleText(u, now)}</span>
                  </span>
                  {pending && u.id !== waitingOwner?.id && (
                    <span className="rtail">
                      <Button
                        variant="secondary"
                        size="sm"
                        busy={recovery.state?.id === u.id && recovery.state.busy}
                        busyText="กำลังส่ง…"
                        aria-label={`ส่งลิงก์อีกครั้ง ${u.email}`}
                        onClick={() => void recovery.resend(u.id, u.email)}
                      >
                        ส่งลิงก์อีกครั้ง
                      </Button>
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {users?.filter((u) => !u.activated && u.id !== waitingOwner?.id).map((u) => (
          <div key={`rec-${u.id}`} className="shop-cust-rec">
            <InviteRecoveryView
              state={recovery.state}
              id={u.id}
              who="ลูกค้า"
              label={u.firstName || u.email}
              onCopy={() => void recovery.copy()}
            />
          </div>
        ))}
        <p className="shop-cap">คนในบ้านเห็นบ่อเดียวกับลูกค้า สั่งปั๊มได้ แต่ตั้งกฎและเชิญคนอื่นไม่ได้</p>
      </section>
    </div>
  )
}
