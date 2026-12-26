// Customer detail view: profile, call/invite/reset actions, assigned ponds, and household access ("คนที่ดูบ่อได้").
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { archived } from '@/app/features'
import { DetailFrame, type FrameState } from '@/app/frames'
import { qk, qkRoot } from '@/app/queryKeys'
import { useSession } from '@/app/session'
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
import { Dialog } from '@/ui/Dialog'
import { Empty, Skeleton } from '@/ui/Feedback'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { useToast } from '@/ui/Toast'
import { CustomerPondsOverlay, EditCustomerOverlay } from './CustomerAccessOverlays'
import { impersonateErrorText } from './impersonateError'
import { InviteRecoveryView, useInviteRecovery } from './inviteRecovery'
import { unassignPondConfirmCopy } from './pondAccessCopy'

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

/** Picks the single canonical account when pondPeople is archived (Q2 A). */
export function primaryUserOf(users: AppUser[] | null): AppUser | null {
  if (!users || users.length === 0) return null
  return users.find((u) => u.activated) ?? users[0] ?? null
}

function accountStatusText(users: AppUser[] | null, now: number, peopleArchived: boolean): { text: string; tone?: 'warn' | 'ok' | 'muted' } {
  if (users === null) return { text: 'กำลังโหลดบัญชี…', tone: 'muted' }
  if (users.length === 0) return { text: 'ยังไม่มีบัญชี', tone: 'muted' }
  if (peopleArchived) {
    const primary = primaryUserOf(users)
    if (!primary) return { text: 'ยังไม่มีบัญชี', tone: 'muted' }
    if (!primary.activated) return { text: 'รอเปิดลิงก์เชิญ', tone: 'warn' }
    if (primary.lastLoginTs === null) return { text: 'ยังไม่เคยเข้าแอป', tone: 'muted' }
    return { text: `เข้าแอปล่าสุด ${lastSeenText(primary.lastLoginTs, now)}`, tone: 'ok' }
  }
  if (users.every((u) => !u.activated)) return { text: 'รอเปิดลิงก์เชิญ', tone: 'warn' }
  const ts = lastLogin(users)
  if (ts === null) return { text: 'ยังไม่เคยเข้าแอป', tone: 'muted' }
  return { text: `เข้าแอปล่าสุด ${lastSeenText(ts, now)}`, tone: 'ok' }
}

function userRoleText(u: AppUser, now: number): string {
  const state = !u.activated
    ? 'รอเปิดลิงก์เชิญ'
    : u.lastLoginTs === null
      ? 'ยังไม่เคยเข้าแอป'
      : `เข้าแอปล่าสุด ${lastSeenText(u.lastLoginTs, now)}`
  if (archived('familyRole')) return `ลูกค้า · ${state}`
  const role = u.role === 'family' ? 'คนในบ้าน' : 'เจ้าของบ่อ'
  return `${role} · ${state}`
}

export function CustomerDetailPanel({ customerId, rows, allPonds, loading, error, onRetry, now, onInviteMember }: {
  customerId: string
  rows: CustomerRow[]
  allPonds: ShopPond[]
  loading: boolean
  error: boolean
  onRetry: () => void
  now: number
  onInviteMember: (customer: Customer, hasOwner: boolean) => void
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
      <DetailBody key={row.customer.id} row={row} allPonds={allPonds} now={now} onInviteMember={onInviteMember} />
    </DetailFrame>
  )
}

function DetailBody({ row, allPonds, now, onInviteMember }: {
  row: CustomerRow
  allPonds: ShopPond[]
  now: number
  onInviteMember: (customer: Customer, hasOwner: boolean) => void
}) {
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const { startImpersonation } = useSession()
  const [impBusy, setImpBusy] = useState(false)
  const [impError, setImpError] = useState<string | null>(null)
  const [resetBusy, setResetBusy] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [addingPonds, setAddingPonds] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [unassignTarget, setUnassignTarget] = useState<ShopPond | null>(null)
  const [unassignBusy, setUnassignBusy] = useState(false)
  const [deleteUserTarget, setDeleteUserTarget] = useState<AppUser | null>(null)
  const [deleteUserBusy, setDeleteUserBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const recovery = useInviteRecovery(
    (message) => toast.show(message, { level: 'done' }),
    () => void qc.invalidateQueries({ queryKey: qkRoot('customer-users') }),
  )

  const { customer, users, ponds } = row
  const peopleArchived = archived('pondPeople')
  const familyArchived = archived('familyRole')
  const primary = primaryUserOf(users)
  const primaryEmail = (peopleArchived ? primary?.email : users?.[0]?.email) ?? customer.email
  const contactLine = [customer.phone, primaryEmail].filter(Boolean).join(' · ') || 'ยังไม่มีข้อมูลติดต่อ'
  const status = accountStatusText(users, now, peopleArchived)
  const activeUser = peopleArchived
    ? (primary?.activated ? primary : undefined)
    : familyArchived
      ? users?.find((u) => u.activated)
      : (users?.find((u) => u.role !== 'family' && u.activated) ?? users?.find((u) => u.activated))
  const waitingOwner = activeUser
    ? undefined
    : peopleArchived
      ? (primary && !primary.activated ? primary : undefined)
      : familyArchived
        ? users?.find((u) => !u.activated)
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

  const handleImpersonate = async () => {
    if (!activeUser || impBusy) return
    setImpBusy(true)
    setImpError(null)
    try {
      const res = await startImpersonation(activeUser.id, {
        customerId: customer.id,
        label: customer.title,
        email: activeUser.email,
        returnTo: `/shop/customers/${customer.id}`,
      })
      if (res.ok) {
        navigate(ponds.length === 1 ? `/pond/${ponds[0].id}` : '/pond')
      } else {
        setImpError(impersonateErrorText(res.error))
      }
    } finally {
      setImpBusy(false)
    }
  }

  const hasOwner = familyArchived ? (users?.length ?? 0) > 0 : (users ?? []).some((u) => u.role !== 'family')

  const handleDeleteCustomer = async () => {
    if (deleteBusy) return
    setDeleteBusy(true)
    setActionError(null)
    try {
      await tb.deleteCustomer(customer.id)
      void qc.invalidateQueries({ queryKey: qk.customers() })
      void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
      void qc.invalidateQueries({ queryKey: qkRoot('customer-users') })
      toast.show(`ลบลูกค้า ${customer.title} แล้ว`, { level: 'done' })
      setDeleteOpen(false)
      navigate('/shop/customers')
    } catch (e) {
      setActionError(`ลบลูกค้าไม่สำเร็จ ${failText(e)}`)
      setDeleteOpen(false)
    } finally {
      setDeleteBusy(false)
    }
  }

  const handleUnassignPond = async () => {
    if (!unassignTarget || unassignBusy) return
    setUnassignBusy(true)
    setActionError(null)
    const target = unassignTarget
    try {
      await tb.unassignDevice(target.id)
      void qc.invalidateQueries({ queryKey: qkRoot('shop-devices') })
      toast.show(`ถอดบ่อ ${target.name} แล้ว`, { level: 'done' })
      setUnassignTarget(null)
    } catch (e) {
      setActionError(`ถอดบ่อไม่สำเร็จ ${failText(e)}`)
      setUnassignTarget(null)
    } finally {
      setUnassignBusy(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!deleteUserTarget || deleteUserBusy) return
    setDeleteUserBusy(true)
    setActionError(null)
    const target = deleteUserTarget
    try {
      await tb.deleteUser(target.id)
      void qc.invalidateQueries({ queryKey: qk.customerUsers(customer.id) })
      void qc.invalidateQueries({ queryKey: qkRoot('customer-users') })
      toast.show(`ลบบัญชี ${target.firstName || target.email} แล้ว`, { level: 'done' })
      setDeleteUserTarget(null)
    } catch (e) {
      setActionError(`ลบบัญชีไม่สำเร็จ ${failText(e)}`)
      setDeleteUserTarget(null)
    } finally {
      setDeleteUserBusy(false)
    }
  }

  const userIsOwnerOrLastWithPonds = !!deleteUserTarget && ponds.length > 0 && (
    deleteUserTarget.role !== 'family' || (users?.length ?? 0) <= 1
  )

  const unassignCopy = unassignTarget ? unassignPondConfirmCopy(unassignTarget.name, customer.title) : null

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
        {activeUser && (
          <Button
            variant="primary"
            icon="user"
            busy={impBusy}
            busyText="กำลังเข้าสู่บัญชีลูกค้า…"
            onClick={() => void handleImpersonate()}
          >
            เข้าใช้งานในนามลูกค้า
          </Button>
        )}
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
            icon="link"
            busy={recovery.state?.id === waitingOwner.id && recovery.state.busy}
            busyText="กำลังดึงลิงก์…"
            onClick={() => void recovery.copyInvite(waitingOwner.id)}
          >
            คัดลอกลิงก์เชิญ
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
        ) : peopleArchived && users !== null && users.length === 0 ? (
          <Button variant="secondary" icon="userplus" onClick={() => onInviteMember(customer, false)}>
            เชิญบัญชีลูกค้า
          </Button>
        ) : (
          <Button variant="secondary" icon="link" disabled>
            คัดลอกลิงก์เชิญ
          </Button>
        )}
        <Button variant="secondary" icon="pen" onClick={() => setEditing(true)}>
          แก้ไข
        </Button>
        <Button variant="secondary" icon="trash" onClick={() => setDeleteOpen(true)}>
          ลบลูกค้า
        </Button>
      </div>

      {activeUser && (
        <p className="shop-cap">การส่งลิงก์ตั้งรหัสใหม่ต้องเปิดระบบอีเมล (SMTP) บนเซิร์ฟเวอร์ก่อน</p>
      )}
      {waitingOwner && (
        <p className="shop-cap">ลูกค้าต้องเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้</p>
      )}
      {impError && <Note level="bad">{impError}</Note>}
      {waitingOwner && (
        <InviteRecoveryView
          state={recovery.state}
          id={waitingOwner.id}
          label={customer.title}
          onCopy={() => void recovery.retryCopy()}
        />
      )}
      {resetError && <Note level="bad">{resetError}</Note>}
      {actionError && <Note level="bad">{actionError}</Note>}

      <section aria-label={`บ่อของลูกค้า ${customer.title}`}>
        <SectionHeader
          title={`บ่อของลูกค้า · ${ponds.length}`}
          action={{ label: 'เพิ่มบ่อ', icon: 'add', onClick: () => setAddingPonds(true) }}
        />
        {ponds.length === 0 ? (
          <Note level="info">ยังไม่มีบ่อ</Note>
        ) : (
          <div className="lst">
            {ponds.map((p) => {
              const pending = isPendingSnapshot(p)
              const lvl = levelOf(p)
              const icon: IconName = pending ? 'clock' : LEVEL_ICON[lvl]
              const tone: Tone = pending ? 'off' : LEVEL_TONE[lvl]
              const temp = p.view?.temp.value
              const duo = tone !== 'off'
              return (
                <div className="row shop-row-split" key={p.id}>
                  <button
                    type="button"
                    className="shop-row-main"
                    onClick={() => navigate(`/shop/pond/${p.id}`, { state: { backTo: `/shop/customers/${customer.id}` } })}
                  >
                    <span className={duo ? 'rico' : 'rico off'}>
                      <Icon name={icon} size={22} style={duo ? 'duo' : 'line'} tone={duo ? tone : undefined} />
                    </span>
                    <span className="rtx">
                      <span className="rt">{p.name}</span>
                      <span className="rd">{pondStatusLine(p, now)}</span>
                    </span>
                    <span className="shop-pond-vals">
                      {temp !== null && temp !== undefined && <b className="num">{`${temp.toFixed(1)}°`}</b>}
                      <Icon name="right" size={16} />
                    </span>
                  </button>
                  <span className="rtail">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`ถอดบ่อ ${p.name}`}
                      onClick={() => setUnassignTarget(p)}
                    >
                      ถอด
                    </Button>
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {!peopleArchived && (
        <section aria-label={`คนที่ดูบ่อได้ ${customer.title}`}>
          <SectionHeader
            title="คนที่ดูบ่อได้"
            action={{ label: 'เชิญคนเพิ่ม', icon: 'userplus', onClick: () => onInviteMember(customer, hasOwner) }}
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
                    <span className="rtail shop-row-acts">
                      {pending && u.id !== waitingOwner?.id && (
                        <Button
                          variant="secondary"
                          size="sm"
                          busy={recovery.state?.id === u.id && recovery.state.busy}
                          busyText="กำลังดึงลิงก์…"
                          aria-label={`คัดลอกลิงก์เชิญ ${u.email}`}
                          onClick={() => void recovery.copyInvite(u.id)}
                        >
                          คัดลอกลิงก์เชิญ
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`ลบบัญชี ${displayName}`}
                        onClick={() => setDeleteUserTarget(u)}
                      >
                        ลบ
                      </Button>
                    </span>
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
                label={u.firstName || u.email}
                onCopy={() => void recovery.retryCopy()}
              />
            </div>
          ))}
          {!familyArchived && <p className="shop-cap">คนในบ้านเห็นบ่อเดียวกับลูกค้า สั่งปั๊มได้ แต่ตั้งกฎและเชิญคนอื่นไม่ได้</p>}
        </section>
      )}

      <EditCustomerOverlay customer={editing ? customer : null} onClose={() => setEditing(false)} />
      <CustomerPondsOverlay customer={addingPonds ? customer : null} allPonds={allPonds} onClose={() => setAddingPonds(false)} />

      <Dialog
        open={deleteOpen && ponds.length > 0}
        title="ยังลบลูกค้าไม่ได้"
        detail={`${customer.title} ยังมีบ่อผูกอยู่ ${ponds.length} บ่อ กรุณาถอดหรือย้ายบ่อออกให้หมดก่อนจึงจะลบลูกค้าได้`}
        tone="info"
        confirm={{ label: 'เข้าใจแล้ว', variant: 'primary', onClick: () => setDeleteOpen(false) }}
        cancel={{ label: 'ปิด', onClick: () => setDeleteOpen(false) }}
      />
      <Dialog
        open={deleteOpen && ponds.length === 0}
        title={`ลบลูกค้า ${customer.title}?`}
        detail={
          familyArchived
            ? 'บัญชีลูกค้าของรายนี้จะเข้าแอปไม่ได้อีก การลบนี้ย้อนกลับไม่ได้'
            : 'บัญชีลูกค้าและคนในบ้านของรายนี้จะเข้าแอปไม่ได้อีก การลบนี้ย้อนกลับไม่ได้'
        }
        tone="bad"
        confirm={{ label: 'ลบลูกค้า', variant: 'danger', busy: deleteBusy, onClick: () => void handleDeleteCustomer() }}
        cancel={{ label: 'ยกเลิก', disabled: deleteBusy, onClick: () => setDeleteOpen(false) }}
      />
      <Dialog
        open={!!unassignCopy}
        title={unassignCopy?.title ?? ''}
        detail={unassignCopy?.detail ?? ''}
        tone={unassignCopy?.tone ?? 'bad'}
        confirm={{
          label: unassignCopy?.confirmLabel ?? 'ยืนยันถอดบ่อ',
          variant: unassignCopy?.confirmVariant ?? 'danger',
          busy: unassignBusy,
          onClick: () => void handleUnassignPond(),
        }}
        cancel={{ label: 'ยกเลิก', disabled: unassignBusy, onClick: () => setUnassignTarget(null) }}
      />
      <Dialog
        open={!!deleteUserTarget}
        title={deleteUserTarget ? `ลบบัญชี ${deleteUserTarget.firstName || deleteUserTarget.email}?` : ''}
        detail={userIsOwnerOrLastWithPonds
          ? familyArchived
            ? 'บัญชีนี้เป็นบัญชีหลักของลูกค้าหรือบัญชีสุดท้ายของรายนี้ หากลบแล้วลูกค้าจะเข้าแอปดูบ่อไม่ได้จนกว่าจะเชิญบัญชีใหม่'
            : 'บัญชีนี้เป็นเจ้าของบ่อหรือบัญชีสุดท้ายของลูกค้า หากลบแล้วลูกค้าจะเข้าแอปดูบ่อไม่ได้จนกว่าจะเชิญบัญชีใหม่'
          : 'บัญชีนี้จะเข้าสู่ระบบและรับแจ้งเตือนไม่ได้อีก'}
        tone="bad"
        confirm={{ label: 'ลบบัญชี', variant: 'danger', busy: deleteUserBusy, onClick: () => void handleDeleteUser() }}
        cancel={{ label: 'ยกเลิก', disabled: deleteUserBusy, onClick: () => setDeleteUserTarget(null) }}
      />
    </div>
  )
}
