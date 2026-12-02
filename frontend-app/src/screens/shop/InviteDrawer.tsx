// Board จ3: add a customer. Creates the customer, copies the shop contact, gives the ponds, then invites by email.
// Each step is remembered, so a press after a failure carries on from the step that failed and never makes a second customer.
import { useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { validateEmail } from '@/screens/login/validate'
import { explainError } from '@/domain/errors'
import { useShopProfile } from '@/shop/useShopProfile'
import type { ShopPond } from '@/shop/useShopPonds'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { HttpError } from '@/tb/http'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/Sheet'

const BUTTON = 'ส่งลิงก์เชิญทางอีเมล'

/** ThingsBoard says "already exists" with a 400 when a title or an email is taken */
const isTaken = (e: unknown): boolean =>
  e instanceof HttpError && e.status === 400 && /already/i.test(String((e.body as { message?: unknown } | null)?.message ?? ''))

const failText = (e: unknown): string => explainError(e instanceof HttpError ? 'internal_error' : 'network').text

interface Progress {
  customer: Customer | null
  shopDone: boolean
  assigned: Set<string>
  user: AppUser | null
}

function Input({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (a: { id: string; describedBy?: string; invalid?: 'true' }) => React.ReactNode }) {
  const id = useId()
  const describedBy = [hint ? `${id}-h` : '', error ? `${id}-e` : ''].filter(Boolean).join(' ') || undefined
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      {children({ id, describedBy, invalid: error ? 'true' : undefined })}
      {hint && <span className="hint" id={`${id}-h`}>{hint}</span>}
      {error && <p className="ferr" id={`${id}-e`}><Icon name="calert" size={18} /><span><Phrases text={error} /></span></p>}
    </div>
  )
}

function Body({ free, onClose, onDone }: { free: ShopPond[]; onClose: () => void; onDone: (message: string) => void }) {
  const tb = useTb()
  const qc = useQueryClient()
  const { profile, loading: profileLoading } = useShopProfile()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [errs, setErrs] = useState<{ name?: string; email?: string }>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [link, setLink] = useState<{ url: string; manual: boolean; copied: boolean } | null>(null)
  const progress = useRef<Progress>({ customer: null, shopDone: false, assigned: new Set(), user: null })
  const running = useRef(false)
  const [created, setCreated] = useState(false)

  const press = async () => {
    if (running.current) return
    const p = progress.current
    const title = name.trim()
    const mail = email.trim()
    const next = { name: p.customer || title ? undefined : 'กรอกชื่อลูกค้าหรือร้าน', email: validateEmail(mail) }
    setErrs(next)
    if (next.name || next.email) return
    running.current = true
    setBusy(true)
    setProblem(null)
    const stop = (msg: string) => setProblem(msg)
    try {
      if (!p.customer) {
        try {
          p.customer = await tb.createCustomer({ title, phone: phone.trim() || null, email: mail })
        } catch (e) {
          return stop(isTaken(e) ? 'มีลูกค้าชื่อนี้อยู่แล้ว ใช้ชื่ออื่นหรือเพิ่มชื่อเล่นต่อท้าย' : `ยังไม่ได้สร้างลูกค้า ${failText(e)}`)
        }
        setCreated(true)
      }
      const customer = p.customer
      if (!p.shopDone) {
        if (profile && (profile.name || profile.phone)) {
          try {
            await tb.writeCustomerShop(customer.id, { name: profile.name, phone: profile.phone })
          } catch (e) {
            return stop(`สร้างลูกค้าแล้ว แต่ยังคัดลอกชื่อและเบอร์ร้านให้ลูกค้าไม่ได้ ${failText(e)} กดปุ่มอีกครั้งเพื่อทำต่อ`)
          }
        }
        p.shopDone = true
      }
      for (const [id, pond] of Object.entries(picked)) {
        if (p.assigned.has(id)) continue
        try {
          await tb.assignDevice(customer.id, id)
        } catch (e) {
          return stop(`สร้างลูกค้าแล้ว แต่ยังมอบบ่อ ${pond} ไม่ได้ ลองมอบอีกครั้งจากรายการลูกค้า ${failText(e)}`)
        }
        p.assigned.add(id)
      }
      if (!p.user) {
        let sent: { user: AppUser; mailSent: boolean }
        try {
          sent = await tb.inviteUser({ email: mail, firstName: title || customer.title, customerId: customer.id })
        } catch (e) {
          return stop(isTaken(e) ? 'อีเมลนี้มีบัญชีอยู่แล้ว ใส่อีเมลอื่นแล้วกดปุ่มอีกครั้ง ลูกค้าถูกสร้างแล้ว' : `สร้างลูกค้าแล้ว แต่ยังส่งลิงก์เชิญไม่ได้ ${failText(e)} กดปุ่มอีกครั้งเพื่อทำต่อ`)
        }
        p.user = sent.user
        if (sent.mailSent) return onDone(`ส่งลิงก์เชิญไปที่ ${mail} แล้ว`)
      }
      try {
        setLink({ url: await tb.activationLink(p.user.id), manual: false, copied: false })
      } catch (e) {
        stop(`สร้างลูกค้าแล้ว แต่ยังขอลิงก์เปิดบัญชีไม่ได้ ${failText(e)} กดปุ่มอีกครั้งเพื่อลองใหม่`)
      }
    } finally {
      running.current = false
      setBusy(false)
      void qc.invalidateQueries({ queryKey: ['customers'] })
      void qc.invalidateQueries({ queryKey: ['customer-users'] })
      void qc.invalidateQueries({ queryKey: ['shop-devices'] })
    }
  }

  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      setLink({ ...link, copied: true, manual: false })
    } catch {
      setLink({ ...link, copied: false, manual: true })
    }
  }

  const locked = busy || link !== null
  return (
    <>
      <div className="dhead">
        <h2 id="add-t">เพิ่มลูกค้า</h2>
        <button className="back" type="button" aria-label="ปิด" onClick={onClose}><Icon name="x" size={22} /></button>
      </div>
      <Input label="ชื่อลูกค้าหรือร้าน" error={errs.name}>
        {(a) => <input id={a.id} className="inp" value={name} disabled={locked || created} onChange={(e) => setName(e.target.value)} aria-invalid={a.invalid} aria-describedby={a.describedBy} autoComplete="off" />}
      </Input>
      <Input label="อีเมล" hint="ใช้เข้าสู่ระบบ ลูกค้าตั้งรหัสผ่านเองจากลิงก์ในอีเมล ร้านไม่เห็นรหัสผ่าน" error={errs.email}>
        {(a) => <input id={a.id} className="inp" type="email" value={email} disabled={locked} onChange={(e) => setEmail(e.target.value)} aria-invalid={a.invalid} aria-describedby={a.describedBy} autoComplete="off" />}
      </Input>
      <Input label="เบอร์โทร">
        {(a) => <input id={a.id} className="inp" type="tel" value={phone} disabled={locked || created} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />}
      </Input>
      <div className="fld">
        <span className="lb">ให้ดูบ่อไหน</span>
        {free.length === 0 ? (
          <p className="note">ไม่มีบ่อที่ยังว่าง เพิ่มบ่อก่อนหรือเพิ่มทีหลังได้</p>
        ) : (
          <div className="list">
            {free.map((p) => (
              <label className="row pick" key={p.id}>
                <input
                  type="checkbox"
                  checked={p.id in picked}
                  disabled={locked}
                  onChange={(e) => setPicked((cur) => {
                    const { [p.id]: _gone, ...rest } = cur
                    return e.target.checked ? { ...rest, [p.id]: p.name } : rest
                  })}
                />
                <span className="rt"><b>{p.name}</b><small>{p.deviceName}</small></span>
              </label>
            ))}
          </div>
        )}
      </div>
      {problem && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span><Phrases text={problem} /></span></div>}
      {link ? (
        <>
          <div className="note warn" role="status"><Icon name="mail" size={22} /><span><Phrases text="ระบบยังส่งอีเมลไม่ได้ ลูกค้าถูกสร้างแล้ว ส่งลิงก์นี้ให้ลูกค้าเองทาง LINE" /></span></div>
          {link.manual && <input className="inp" readOnly value={link.url} aria-label="ลิงก์เปิดบัญชี" onFocus={(e) => e.currentTarget.select()} />}
          <Button variant="primary" onClick={copy}>คัดลอกลิงก์เปิดบัญชี</Button>
          {link.copied && <p className="note ok" role="status"><Icon name="check" size={22} /><span>คัดลอกลิงก์แล้ว</span></p>}
          <Button variant="secondary" onClick={onClose}>เสร็จแล้ว</Button>
        </>
      ) : (
        <Button variant="primary" busy={busy} busyText="กำลังสร้าง…" disabled={profileLoading} onClick={press}>
          <Icon name="mail" size={20} />{BUTTON}
        </Button>
      )}
    </>
  )
}

export function InviteDrawer({ wide, free, onClose, onDone }: { wide: boolean; free: ShopPond[]; onClose: () => void; onDone: (message: string) => void }) {
  if (wide) {
    return (
      <section className="drawer" aria-labelledby="add-t">
        <Body free={free} onClose={onClose} onDone={onDone} />
      </section>
    )
  }
  return (
    <Sheet open onClose={onClose} labelledBy="add-t">
      <div className="inv"><Body free={free} onClose={onClose} onDone={onDone} /></div>
    </Sheet>
  )
}
