import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useOnline } from '@/app/useOnline'
import { lastSeenText } from '@/domain/overview'
import { canDeleteUser } from '@/domain/roles'
import { copyText } from '@/lib/copyText'
import { validateEmail } from '@/screens/login/validate'
import { failText } from '@/shop/failText'
import type { AppUser } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Avatar } from '@/ui/Avatar'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Drawer } from '@/ui/Drawer'
import { Empty } from '@/ui/Feedback'
import { Note } from '@/ui/Note'
import { Sheet } from '@/ui/Sheet'
import { TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { inviteCreatedNote, InviteRecoveryView, useInviteRecovery } from './inviteRecovery'
import { isTaken, SEND } from './useAddCustomer'

const nameOf = (u: AppUser) => u.firstName ?? u.email

function secondLine(u: AppUser, now: number): string {
  if (!u.activated) return 'รอเปิดลิงก์เชิญ'
  return `${u.email} · ${u.lastLoginTs === null ? 'ยังไม่เคยเข้าแอป' : `เข้าแอปล่าสุด ${lastSeenText(u.lastLoginTs, now)}`}`
}

function TechOverlay({ open, onClose, title, children }: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const phone = useLayout() === 'phone'
  if (phone) {
    return (
      <Sheet open={open} onClose={onClose} title={title}>
        {children}
      </Sheet>
    )
  }
  return (
    <Drawer open={open} onClose={onClose} title={title}>
      {children}
    </Drawer>
  )
}

function AddTechnicianForm({ onClose, onSent }: { onClose: () => void; onSent: (message: string) => void }) {
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [errs, setErrs] = useState<{ name?: string; email?: string }>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [link, setLink] = useState<{ url: string; ttlMs: number | null; copyFailed: boolean; copied: boolean } | null>(null)
  const [made, setMade] = useState<AppUser | null>(null)
  const madeRef = useRef<AppUser | null>(null)
  const running = useRef(false)

  const press = async () => {
    if (running.current) return
    const next = {
      name: madeRef.current || name.trim() ? undefined : 'กรอกชื่อช่าง',
      email: madeRef.current ? undefined : validateEmail(email),
    }
    setErrs(next)
    if (next.name || next.email) return
    running.current = true
    setBusy(true)
    setProblem(null)
    try {
      if (!madeRef.current) {
        try {
          const sent = await tb.inviteUser({ email: email.trim(), firstName: name.trim(), technician: true, sendMail: false })
          madeRef.current = sent.user
          setMade(sent.user)
          void qc.invalidateQueries({ queryKey: qk.admins() })
          if (sent.mailSent) {
            onSent(`ส่งลิงก์เชิญไปที่ ${email.trim()} แล้ว`)
            return
          }
        } catch (e) {
          setProblem(isTaken(e) ? 'อีเมลนี้มีบัญชีอยู่แล้ว ใช้อีเมลอื่น' : `สร้างบัญชีไม่สำเร็จ ${failText(e)}`)
          return
        }
      }
      try {
        const info = await tb.activationLinkInfo(madeRef.current.id)
        setLink({ url: info.url, ttlMs: info.ttlMs, copyFailed: false, copied: false })
      } catch (e) {
        setProblem(`ขอลิงก์เชิญไม่สำเร็จ กด "${SEND}" อีกครั้งเพื่อลองใหม่ บัญชีช่างถูกสร้างแล้ว ${failText(e)}`)
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!link) return
    try {
      await copyText(link.url)
      setLink({ ...link, copied: true, copyFailed: false })
      toast.show('คัดลอกแล้ว', { level: 'done' })
    } catch {
      setLink({ ...link, copied: false, copyFailed: true })
    }
  }

  const locked = busy || made !== null

  return (
    <TechOverlay open onClose={() => { if (!busy) onClose() }} title="เพิ่มช่าง">
      <div className="shop-inv-form">
        <TextField label="ชื่อช่าง" value={name} onChange={setName} error={errs.name} disabled={locked} autoComplete="off" />
        <TextField
          label="อีเมล"
          value={email}
          onChange={setEmail}
          help="ใช้เข้าสู่ระบบ ร้านคัดลอกลิงก์เปิดบัญชีส่งให้ช่างเอง ร้านไม่เห็นรหัสผ่าน"
          error={errs.email}
          disabled={locked}
          inputMode="email"
          autoComplete="off"
        />
        {problem && <Note level="bad">{problem}</Note>}
        {link ? (
          <div className="shop-stack">
            <Note level="info">{inviteCreatedNote('ช่าง', link.ttlMs)}</Note>
            <Button variant="primary" onClick={() => void copy()}>
              คัดลอกลิงก์เชิญ
            </Button>
            {link.copyFailed && <Note level="warn">คัดลอกไม่สำเร็จ ลองกดคัดลอกอีกครั้ง</Note>}
            {link.copied && <Note level="info">คัดลอกลิงก์แล้ว</Note>}
            <Button variant="secondary" onClick={onClose}>
              เสร็จแล้ว
            </Button>
          </div>
        ) : (
          <Button variant="primary" icon="link" busy={busy} busyText="กำลังสร้าง…" onClick={() => void press()}>
            {SEND}
          </Button>
        )}
      </div>
    </TechOverlay>
  )
}

/** `/shop/settings/techs` (owner only): manages technician accounts and invites. */
export function TechnicianAccounts() {
  const tb = useTb()
  const qc = useQueryClient()
  const online = useOnline()
  const toast = useToast()
  const { user: me } = useSession()
  const admins = useQuery({ queryKey: qk.admins(), queryFn: () => tb.tenantAdmins() })

  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<AppUser | null>(null)
  const [delBusy, setDelBusy] = useState(false)
  const delLock = useRef(false)
  const [now] = useState(() => Date.now())

  const recovery = useInviteRecovery(
    (message) => toast.show(message, { level: 'done' }),
    () => void qc.invalidateQueries({ queryKey: qk.admins() }),
  )

  const list = admins.data ?? []
  const owners = list.filter((u) => u.role === 'owner')
  const techs = list.filter((u) => u.role === 'technician')
  const sorted = [...owners, ...techs]

  const frameState: FrameState =
    admins.isError && !admins.data
      ? 'loadError'
      : admins.isPending && !admins.data
        ? 'loading'
        : !online
          ? 'phoneOffline'
          : 'ready'

  const removeTech = async () => {
    if (!deleting || delLock.current) return
    delLock.current = true
    setDelBusy(true)
    try {
      await tb.deleteUser(deleting.id)
      void qc.invalidateQueries({ queryKey: qk.admins() })
      toast.show(`ลบบัญชีช่าง ${nameOf(deleting)} แล้ว`, { level: 'info' })
      setDeleting(null)
    } catch (e) {
      toast.show(`ลบไม่สำเร็จ ${failText(e)}`, { level: 'bad' })
    } finally {
      delLock.current = false
      setDelBusy(false)
    }
  }

  return (
    <DetailFrame
      title="ช่างในร้าน"
      subtitle="เพิ่มหรือลบบัญชีช่างของร้าน"
      backTo="/shop/settings"
      state={frameState}
      onRetry={() => void admins.refetch()}
    >
      <div className="shop-stack">
        <div className="sh">
          <div className="shl">
            <h2 className="sht">{`บัญชีในร้าน · ${sorted.length}`}</h2>
          </div>
          <Button variant="link" icon="add" disabled={!online} onClick={() => setAdding(true)}>
            เพิ่มช่าง
          </Button>
        </div>

        {techs.length === 0 && owners.length === 0 ? (
          <Empty icon="users" tone="idle" title="ยังไม่มีบัญชีในร้าน" />
        ) : (
          <div className="lst" role="list" aria-label="บัญชีช่าง">
            {sorted.map((u) => {
              const isOwner = u.role === 'owner'
              const canDel = !!me && canDeleteUser(me, u)
              return (
                <div key={u.id} role="listitem" className="row shop-tech-row">
                  <Avatar name={nameOf(u)} size={32} />
                  <div className="rtx">
                    <span className="rt">{nameOf(u)}</span>
                    <span className="rd">{secondLine(u, now)}</span>
                    <InviteRecoveryView
                      state={recovery.state}
                      id={u.id}
                      label={u.email}
                      onCopy={() => void recovery.retryCopy()}
                    />
                  </div>
                  <div className="shop-tech-acts">
                    {isOwner && <Badge level="blue">เจ้าของร้าน</Badge>}
                    {!u.activated && (
                      <Button
                        variant="secondary"
                        size="sm"
                        full={false}
                        disabled={!online}
                        busy={recovery.state?.id === u.id && recovery.state.busy}
                        busyText="กำลังดึงลิงก์…"
                        aria-label={`คัดลอกลิงก์เชิญ ${u.email}`}
                        onClick={() => void recovery.copyInvite(u.id)}
                      >
                        คัดลอกลิงก์เชิญ
                      </Button>
                    )}
                    {canDel && (
                      <Button
                        variant="secondary"
                        size="sm"
                        full={false}
                        disabled={!online}
                        aria-label={`ลบ ${nameOf(u)}`}
                        onClick={() => setDeleting(u)}
                      >
                        ลบ
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <Note level="info">ช่างทุกคนดูทุกบ่อ สั่งงาน และตั้งค่าช่างได้ แต่เข้าเมนูข้อมูลร้านและบัญชีช่างไม่ได้</Note>
      </div>

      {adding && (
        <AddTechnicianForm
          onClose={() => setAdding(false)}
          onSent={(msg) => {
            setAdding(false)
            toast.show(msg, { level: 'done' })
          }}
        />
      )}

      <Dialog
        open={!!deleting}
        tone="bad"
        title={deleting ? `ลบบัญชีช่าง ${nameOf(deleting)}?` : ''}
        detail="ช่างคนนี้จะเข้าแอปไม่ได้อีก บันทึกเก่าใน ThingsBoard ยังอยู่"
        confirm={{
          label: 'ลบบัญชี',
          variant: 'danger',
          busy: delBusy,
          onClick: () => void removeTech(),
        }}
        cancel={{
          label: 'ยกเลิก',
          disabled: delBusy,
          onClick: () => {
            if (!delBusy) setDeleting(null)
          },
        }}
      />
    </DetailFrame>
  )
}
