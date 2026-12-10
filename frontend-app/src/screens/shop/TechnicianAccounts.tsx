// Board จ8: the technician accounts of the shop. The owner adds one by invite and deletes one after being asked.
import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { canDeleteUser } from '@/domain/roles'
import { lastSeenText } from '@/domain/overview'
import { validateEmail } from '@/screens/login/validate'
import { failText } from '@/shop/failText'
import { useSession } from '@/app/session'
import type { AppUser } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/legacy/Sheet'
import { Toast } from '@/ui/legacy/Toast'
import { useInviteRecovery, InviteRecoveryView } from './inviteRecovery'
import { Input, Note, useFlash } from './parts'
import { isTaken, SEND } from './useAddCustomer'
import { copyText } from '@/lib/copyText'
import { qk } from '@/app/queryKeys'

const nameOf = (u: AppUser) => u.firstName ?? u.email

function secondLine(u: AppUser, now: number): string {
  if (!u.activated) return 'รอเปิดลิงก์เชิญ'
  return `${u.email} · ${u.lastLoginTs === null ? 'ยังไม่เคยเข้าแอป' : `เข้าแอปล่าสุด ${lastSeenText(u.lastLoginTs, now)}`}`
}

function ConfirmDelete({ user, onClose }: { user: AppUser; onClose: () => void }) {
  const tb = useTb()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const running = useRef(false)
  const remove = async () => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setProblem(null)
    try {
      await tb.deleteUser(user.id)
      void qc.invalidateQueries({ queryKey: qk.admins() })
      onClose()
    } catch (e) {
      setProblem(`ลบไม่สำเร็จ ${failText(e)}`)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return (
    <Sheet open onClose={busy ? () => {} : onClose} labelledBy="del-t">
      <div className="inv">
        <h2 id="del-t">ลบบัญชีช่าง {nameOf(user)}?</h2>
        <p>ช่างคนนี้จะเข้าแอปไม่ได้อีก บันทึกเก่าใน ThingsBoard ยังอยู่</p>
        {problem && <Note level="bad" alert text={problem} />}
        <Button variant="danger" busy={busy} busyText="กำลังลบ…" onClick={() => void remove()}>ลบบัญชี</Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>ยกเลิก</Button>
      </div>
    </Sheet>
  )
}

function AddForm({ onClose, onSent }: { onClose: () => void; onSent: (message: string) => void }) {
  const tb = useTb()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [errs, setErrs] = useState<{ name?: string; email?: string }>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [link, setLink] = useState<{ url: string; manual: boolean; copied: boolean } | null>(null)
  // the account made by the first press: a press after a failure goes on from there and never invites twice
  const made = useRef<AppUser | null>(null)
  const running = useRef(false)

  const press = async () => {
    if (running.current) return
    const next = { name: made.current || name.trim() ? undefined : 'กรอกชื่อช่าง', email: made.current ? undefined : validateEmail(email) }
    setErrs(next)
    if (next.name || next.email) return
    running.current = true
    setBusy(true)
    setProblem(null)
    try {
      if (!made.current) {
        try {
          const sent = await tb.inviteUser({ email: email.trim(), firstName: name.trim(), technician: true })
          made.current = sent.user
          void qc.invalidateQueries({ queryKey: qk.admins() })
          if (sent.mailSent) {
            onSent(`ส่งลิงก์เชิญไปที่ ${email.trim()} แล้ว`)
            return
          }
        } catch (e) {
          setProblem(isTaken(e) ? 'อีเมลนี้มีบัญชีอยู่แล้ว ใช้อีเมลอื่น' : `ส่งลิงก์เชิญไม่สำเร็จ ${failText(e)}`)
          return
        }
      }
      try {
        setLink({ url: await tb.activationLink(made.current.id), manual: false, copied: false })
      } catch (e) {
        setProblem(`ขอลิงก์เปิดบัญชีไม่สำเร็จ กด "${SEND}" อีกครั้งเพื่อลองใหม่ บัญชีช่างถูกสร้างแล้ว ${failText(e)}`)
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
      setLink({ ...link, copied: true, manual: false })
    } catch {
      setLink({ ...link, copied: false, manual: true })
    }
  }

  const locked = busy || made.current !== null
  return (
    <Sheet open onClose={busy ? () => {} : onClose} labelledBy="tech-t">
    <div className="inv">
      <div className="dhead">
        <h2 id="tech-t">เพิ่มช่าง</h2>
        <button className="back" type="button" aria-label="ปิด" disabled={busy} onClick={onClose}><Icon name="x" size={22} /></button>
      </div>
      <Input label="ชื่อช่าง" error={errs.name}>
        {(a) => <input id={a.id} className="inp" value={name} disabled={locked} onChange={(e) => setName(e.target.value)} aria-invalid={a.invalid} aria-describedby={a.describedBy} autoComplete="off" />}
      </Input>
      <Input label="อีเมล" hint="ใช้เข้าสู่ระบบ ช่างตั้งรหัสผ่านเองจากลิงก์ในอีเมล ร้านไม่เห็นรหัสผ่าน" error={errs.email}>
        {(a) => <input id={a.id} className="inp" type="email" value={email} disabled={locked} onChange={(e) => setEmail(e.target.value)} aria-invalid={a.invalid} aria-describedby={a.describedBy} autoComplete="off" />}
      </Input>
      {problem && <Note level="bad" alert text={problem} />}
      {link ? (
        <>
          <div className="note warn" role="status"><Icon name="mail" size={22} /><span><Phrases text="ระบบยังส่งอีเมลไม่ได้ สร้างบัญชีช่างแล้ว ส่งลิงก์นี้ให้ช่างเองทาง LINE" /></span></div>
          {link.manual && <input className="inp" readOnly value={link.url} aria-label="ลิงก์เปิดบัญชี" onFocus={(e) => e.currentTarget.select()} />}
          <Button variant="primary" onClick={() => void copy()}>คัดลอกลิงก์เปิดบัญชี</Button>
          {link.copied && <Note level="ok" icon="check" text="คัดลอกลิงก์แล้ว" />}
          <Button variant="secondary" onClick={onClose}>เสร็จแล้ว</Button>
        </>
      ) : (
        <Button variant="primary" busy={busy} busyText="กำลังสร้าง…" onClick={() => void press()}><Icon name="mail" size={20} />{SEND}</Button>
      )}
    </div>
    </Sheet>
  )
}

export function TechnicianAccounts({ admins, loading, error, retry }: { admins: AppUser[]; loading: boolean; error: boolean; retry: () => void }) {
  const { user: me } = useSession()
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<AppUser | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [toastOn, flash] = useFlash()
  const recovery = useInviteRecovery(
    (message) => {
      setToast(message)
      flash()
    },
    () => void qc.invalidateQueries({ queryKey: qk.admins() }),
  )
  const now = Date.now()
  const techs = admins.filter((u) => u.role === 'technician')

  let body
  if (error) {
    body = (
      <div className="pbody">
        <Note level="bad" alert text="โหลดบัญชีช่างไม่สำเร็จ" />
        <Button variant="secondary" small onClick={retry}>ลองอีกครั้ง</Button>
      </div>
    )
  } else if (loading) {
    body = <div className="pbody"><p role="status" className="none">กำลังโหลด…</p></div>
  } else if (techs.length === 0) {
    body = <div className="pbody"><p className="note">ยังไม่มีบัญชีช่าง กดเพิ่มช่างเพื่อเชิญคนแรก</p></div>
  } else {
    body = (
      <ul className="list" aria-label="บัญชีช่าง">
        {techs.map((u) => (
          <li className="row tech" key={u.id}>
            <span className="rt"><b>{nameOf(u)}</b><small>{secondLine(u, now)}</small></span>
            {!u.activated && (
              <Button variant="secondary" small busy={recovery.state?.id === u.id && recovery.state.busy} busyText="กำลังส่ง…" aria-label={`ส่งลิงก์อีกครั้ง ${u.email}`} onClick={() => void recovery.resend(u.id, u.email)}>ส่งลิงก์อีกครั้ง</Button>
            )}
            <InviteRecoveryView state={recovery.state} id={u.id} who="ช่าง" label={u.email} onCopy={() => void recovery.copy()} />
            {me && canDeleteUser(me, u) && (
              <Button variant="secondary" small aria-label={`ลบ ${nameOf(u)}`} onClick={() => setDeleting(u)}>ลบ</Button>
            )}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <section className="panel" aria-labelledby="techs-t">
      <div className="ph2">
        <h2 id="techs-t">บัญชีช่าง</h2>
        <Button variant="primary" small onClick={() => setAdding(true)}><Icon name="plus" size={20} />เพิ่มช่าง</Button>
      </div>
      {body}
      {adding && (
        <AddForm onClose={() => setAdding(false)} onSent={(m) => { setAdding(false); setToast(m); flash() }} />
      )}
      {deleting && <ConfirmDelete user={deleting} onClose={() => setDeleting(null)} />}
      {toastOn && toast && <Toast>{toast}</Toast>}
    </section>
  )
}
