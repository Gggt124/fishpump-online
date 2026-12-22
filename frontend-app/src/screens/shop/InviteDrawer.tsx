// F add-customer and invite-family overlays (Sheet on phone, Drawer on narrow/desk).
// Activation links are copied via the LAN-safe helper and never shown as raw URL text on screen.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { archived } from '@/app/features'
import { qk, qkRoot } from '@/app/queryKeys'
import { copyText } from '@/lib/copyText'
import { validateEmail } from '@/screens/login/validate'
import { failText } from '@/shop/failText'
import type { ShopPond } from '@/shop/useShopPonds'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Checkbox } from '@/ui/Checkbox'
import { Note } from '@/ui/Note'
import { Segmented } from '@/ui/Segmented'
import { TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { ShopOverlay } from './ShopOverlay'
import { isTaken, SEND, type AddFlow } from './useAddCustomer'

function AddCustomerBody({ f, free, onClose }: { f: AddFlow; free: ShopPond[]; onClose: () => void }) {
  const toast = useToast()
  const { busy, created, link } = f
  const locked = busy || link !== null
  const prevCopied = useRef(false)

  useEffect(() => {
    const nowCopied = !!link?.copied
    if (nowCopied && !prevCopied.current) {
      toast.show('คัดลอกแล้ว', { level: 'done' })
    }
    prevCopied.current = nowCopied
  }, [link?.copied, toast])

  // ponds already assigned in a partially completed flow leave the free list: keep showing picked ones
  const pondOptions = [
    ...free,
    ...Object.entries(f.picked)
      .filter(([id]) => !free.some((p) => p.id === id))
      .map(([id, name]) => ({ id, name, deviceName: '' })),
  ]

  return (
    <div className="shop-inv-form">
      <TextField
        label="ชื่อลูกค้าหรือร้าน"
        value={f.name}
        onChange={f.setName}
        error={f.errs.name}
        disabled={locked || created}
        autoComplete="off"
      />
      <TextField
        label="อีเมล"
        value={f.email}
        onChange={f.setEmail}
        help="ใช้เข้าสู่ระบบ ลูกค้าตั้งรหัสผ่านเองจากลิงก์ในอีเมล ร้านไม่เห็นรหัสผ่าน"
        error={f.errs.email}
        disabled={locked}
        inputMode="email"
        autoComplete="off"
      />
      <TextField
        label="เบอร์โทร"
        value={f.phone}
        onChange={f.setPhone}
        disabled={locked || created}
        inputMode="tel"
        autoComplete="off"
      />
      <div className="fld">
        <span className="flb">ให้ดูบ่อไหน</span>
        {free.length === 0 && !created ? (
          <Note level="info">ไม่มีบ่อที่ยังว่าง เพิ่มบ่อก่อนหรือเพิ่มทีหลังได้</Note>
        ) : (
          <div className="shop-inv-ponds">
            {pondOptions.map((p) => (
              <Checkbox
                key={p.id}
                label={p.deviceName ? `${p.name} (${p.deviceName})` : p.name}
                checked={p.id in f.picked}
                disabled={locked || created}
                onChange={(checked) =>
                  f.setPicked((cur) => {
                    const { [p.id]: _gone, ...rest } = cur
                    return checked ? { ...rest, [p.id]: p.name } : rest
                  })
                }
              />
            ))}
          </div>
        )}
        {created && (
          <div className="fmsg">ลูกค้าถูกเพิ่มแล้ว เลือกบ่อใหม่ในรอบนี้ไม่ได้ ใช้บ่อที่เลือกไว้ตอนกดครั้งแรก</div>
        )}
      </div>

      {!created && f.shop.error && (
        <div className="shop-stack">
          <Note level="bad">โหลดข้อมูลร้านไม่สำเร็จ</Note>
          <div>
            <Button variant="secondary" size="sm" full={false} onClick={f.shop.retry}>
              ลองอีกครั้ง
            </Button>
          </div>
        </div>
      )}

      {f.problem && <Note level="bad">{f.problem}</Note>}

      {link ? (
        <div className="shop-stack">
          <Note level="warn">ระบบยังส่งอีเมลไม่ได้ ลูกค้าถูกสร้างแล้ว ส่งลิงก์นี้ให้ลูกค้าเองทาง LINE</Note>
          <p className="shop-cap">ลิงก์ใช้ได้ 7 วัน</p>
          <Button variant="primary" onClick={() => void f.copy()}>
            คัดลอกลิงก์เปิดบัญชี
          </Button>
          {link.manual && <Note level="warn">คัดลอกไม่สำเร็จ ลองกดคัดลอกอีกครั้ง</Note>}
          {link.copied && <Note level="info">คัดลอกลิงก์แล้ว</Note>}
          <Button variant="secondary" onClick={() => { f.reset(); onClose() }}>
            เสร็จแล้ว
          </Button>
        </div>
      ) : (
        <div className="shop-stack">
          <Button variant="primary" busy={busy} busyText="กำลังสร้าง…" disabled={f.blocked} onClick={() => void f.press()}>
            {SEND}
          </Button>
          {created && (
            <Button variant="secondary" disabled={busy} onClick={f.reset}>
              เริ่มใหม่
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

export function InviteDrawer({ open = true, flow, free, onClose }: {
  open?: boolean
  wide?: boolean
  flow: AddFlow
  free: ShopPond[]
  onClose: () => void
}) {
  return (
    <ShopOverlay open={open} onClose={() => { if (!flow.busy) onClose() }} title="เพิ่มลูกค้า">
      <AddCustomerBody f={flow} free={free} onClose={onClose} />
    </ShopOverlay>
  )
}

export function MemberInviteDrawer({ customer, hasOwner, initialName, initialEmail, singleAccount, onClose }: {
  customer: Customer | null
  hasOwner: boolean
  initialName?: string
  initialEmail?: string
  singleAccount?: boolean
  onClose: () => void
}) {
  if (!customer) return null
  return (
    <MemberInviteForm
      key={customer.id}
      customer={customer}
      defaultRole={hasOwner ? 'family' : 'owner'}
      initialName={initialName}
      initialEmail={initialEmail}
      singleAccount={singleAccount}
      onClose={onClose}
    />
  )
}

function MemberInviteForm({ customer, defaultRole, initialName, initialEmail, singleAccount, onClose }: {
  customer: Customer
  defaultRole: 'family' | 'owner'
  initialName?: string
  initialEmail?: string
  singleAccount?: boolean
  onClose: () => void
}) {
  const tb = useTb()
  const qc = useQueryClient()
  const toast = useToast()
  const hideRole = archived('familyRole') || !!singleAccount
  const [role, setRole] = useState<'family' | 'owner'>(hideRole ? 'owner' : defaultRole)
  const [name, setName] = useState(initialName ?? '')
  const [email, setEmail] = useState(initialEmail ?? '')
  const [errs, setErrs] = useState<{ name?: string; email?: string }>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [link, setLink] = useState<{ url: string; copyFailed: boolean; copied: boolean } | null>(null)
  const [created, setCreated] = useState(false)
  const made = useRef<AppUser | null>(null)
  const running = useRef(false)

  const press = async () => {
    if (running.current) return
    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    const next = {
      name: made.current || trimmedName ? undefined : 'กรอกชื่อ',
      email: made.current ? undefined : validateEmail(trimmedEmail),
    }
    setErrs(next)
    if (next.name || next.email) return

    running.current = true
    setBusy(true)
    setProblem(null)
    try {
      if (!made.current) {
        try {
          const sent = await tb.inviteUser({
            email: trimmedEmail,
            firstName: trimmedName,
            customerId: customer.id,
            ...(hideRole ? {} : { family: role === 'family' }),
          })
          made.current = sent.user
          setCreated(true)
          void qc.invalidateQueries({ queryKey: qk.customerUsers(customer.id) })
          void qc.invalidateQueries({ queryKey: qkRoot('customer-users') })
          if (sent.mailSent) {
            toast.show(`ส่งลิงก์เชิญไปที่ ${trimmedEmail} แล้ว`, { level: 'done' })
            onClose()
            return
          }
        } catch (e) {
          setProblem(isTaken(e) ? 'อีเมลนี้มีบัญชีอยู่แล้ว ใช้อีเมลอื่น' : `ส่งลิงก์เชิญไม่สำเร็จ ${failText(e)}`)
          return
        }
      }
      try {
        setLink({ url: await tb.activationLink(made.current.id), copyFailed: false, copied: false })
      } catch (e) {
        setProblem(`ขอลิงก์เปิดบัญชีไม่สำเร็จ กด "${SEND}" อีกครั้งเพื่อลองใหม่ บัญชีถูกสร้างแล้ว ${failText(e)}`)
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

  const locked = busy || created
  const roleNote = role === 'family'
    ? `เห็นบ่อเดียวกับ ${customer.title} · สั่งปั๊มได้ ตั้งกฎและเชิญคนอื่นไม่ได้`
    : `มีสิทธิ์เต็มสำหรับบ่อของ ${customer.title} · ตั้งกฎแจ้งเตือนและเชิญคนในบ้านได้`

  return (
    <ShopOverlay open onClose={() => { if (!busy) onClose() }} title={singleAccount ? 'เชิญบัญชีลูกค้า' : 'เชิญคนเพิ่ม'}>
      <div className="shop-inv-form">
        {!hideRole && (
          <>
            <div className="fld">
              <span className="flb">บทบาท</span>
              <Segmented
                label="บทบาท"
                value={role}
                onChange={setRole}
                disabled={locked}
                options={[
                  { value: 'family', text: 'คนในบ้าน' },
                  { value: 'owner', text: 'เจ้าของบ่อ' },
                ]}
              />
            </div>
            <Note level="info">{roleNote}</Note>
          </>
        )}
        <TextField
          label="ชื่อ"
          value={name}
          onChange={setName}
          error={errs.name}
          disabled={locked}
          autoComplete="off"
        />
        <TextField
          label="อีเมล"
          value={email}
          onChange={setEmail}
          help="ใช้เข้าสู่ระบบ ตั้งรหัสผ่านเองจากลิงก์ในอีเมล ร้านไม่เห็นรหัสผ่าน"
          error={errs.email}
          disabled={locked}
          inputMode="email"
          autoComplete="off"
        />
        {problem && <Note level="bad">{problem}</Note>}
        {link ? (
          <div className="shop-stack">
            <Note level="warn">
              {hideRole
                ? 'สร้างบัญชีแล้ว · ระบบยังส่งอีเมลไม่ได้ ส่งลิงก์นี้ให้ลูกค้าเปิดบัญชีเอง ลิงก์ใช้ได้ 7 วัน'
                : `สร้างบัญชีแล้ว · ระบบยังส่งอีเมลไม่ได้ ส่งลิงก์นี้ให้${role === 'family' ? 'คนในบ้าน' : 'เจ้าของบ่อ'}เปิดบัญชีเอง ลิงก์ใช้ได้ 7 วัน`}
            </Note>
            <Button variant="primary" onClick={() => void copy()}>
              คัดลอกลิงก์เปิดบัญชี
            </Button>
            {link.copyFailed && <Note level="warn">คัดลอกไม่สำเร็จ ลองกดคัดลอกอีกครั้ง</Note>}
            {link.copied && <Note level="info">คัดลอกลิงก์แล้ว</Note>}
            <Button variant="secondary" onClick={onClose}>
              เสร็จแล้ว
            </Button>
          </div>
        ) : (
          <Button variant="primary" busy={busy} busyText="กำลังสร้าง…" onClick={() => void press()}>
            {SEND}
          </Button>
        )}
      </div>
    </ShopOverlay>
  )
}
