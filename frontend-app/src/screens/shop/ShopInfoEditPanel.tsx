import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { archived } from '@/app/features'
import { FormFrame, type FrameState } from '@/app/frames'
import { qk } from '@/app/queryKeys'
import { useOnline } from '@/app/useOnline'
import { copyToCustomers } from '@/domain/roles'
import { failText } from '@/shop/failText'
import { useShopProfile } from '@/shop/useShopProfile'
import type { Customer, ShopProfile } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Note } from '@/ui/Note'
import { TextArea, TextField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'

const PHONE = /^[0-9\s-]*$/
const clean = (s: string): string | null => s.trim() || null

interface CustomersState {
  state: 'loading' | 'error' | 'ready'
  list: Customer[]
  retry(): void
}

interface CopyState {
  n: number
  done: number
  failed: Customer[]
  values: {
    name: string | null
    phone: string | null
    info?: {
      hours?: string | null
      afterHours?: string | null
      contact?: string | null
      facebook?: string | null
      line?: string | null
    }
  }
}

function ShopInfoForm({ profile, customers, online }: { profile: ShopProfile; customers: CustomersState; online: boolean }) {
  const tb = useTb()
  const shop = useShopProfile()
  const toast = useToast()
  const [name, setName] = useState(profile.name ?? '')
  const [phone, setPhone] = useState(profile.phone ?? '')
  const [hours, setHours] = useState(profile.hours ?? '')
  const [afterHours, setAfterHours] = useState(profile.afterHours ?? '')
  const [contact, setContact] = useState(profile.contact ?? '')
  const [facebook, setFacebook] = useState(profile.facebook ?? '')
  const [line, setLine] = useState(profile.line ?? '')
  const [server, setServer] = useState(profile.server ?? '')
  const [phoneErr, setPhoneErr] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [copy, setCopy] = useState<CopyState | null>(null)
  const running = useRef(false)

  const copyTo = async (list: Customer[], n: number, values: CopyState['values']) => {
    const before = n - list.length
    setCopy({ n, done: before, failed: [], values })
    const r = await copyToCustomers(
      tb,
      list.map((c) => c.id),
      values,
      (d) => setCopy((c) => (c ? { ...c, done: before + d } : c)),
    )
    const failed = list.filter((c) => r.failed.includes(c.id))
    setCopy({ n, done: n - failed.length, failed, values })
    if (failed.length === 0) {
      toast.show('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่', { level: 'done' })
    }
  }

  const press = async () => {
    if (running.current || !online) return
    const bad = PHONE.test(phone) ? undefined : 'เบอร์ใส่ได้เฉพาะตัวเลข ขีด และช่องว่าง'
    setPhoneErr(bad)
    if (bad || customers.state !== 'ready') return
    running.current = true
    setBusy(true)
    setProblem(null)
    setCopy(null)
    try {
      const nextHours = clean(hours)
      const nextAfterHours = clean(afterHours)
      const nextContact = clean(contact)
      const nextFacebook = clean(facebook)
      const nextLine = clean(line)
      const extended = !archived('shopExtendedInfo')
      const values: CopyState['values'] = {
        name: clean(name),
        phone: clean(phone),
        info: {
          ...(extended ? { hours: nextHours, afterHours: nextAfterHours } : {}),
          contact: nextContact,
          facebook: nextFacebook,
          line: nextLine,
        },
      }
      try {
        await shop.save({
          name: values.name,
          phone: values.phone,
          server: clean(server),
          contact: nextContact,
          facebook: nextFacebook,
          line: nextLine,
          ...(extended ? { hours: nextHours, afterHours: nextAfterHours } : {}),
        })
      } catch (e) {
        setProblem(`บันทึกไม่สำเร็จ ${failText(e)}`)
        return
      }
      if (customers.list.length > 0) {
        await copyTo(customers.list, customers.list.length, values)
      } else {
        toast.show('บันทึกแล้ว ลูกค้าทุกรายเห็นข้อมูลร้านใหม่', { level: 'done' })
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  const retryCopy = async () => {
    if (running.current || !copy || !online) return
    running.current = true
    setBusy(true)
    try {
      await copyTo(copy.failed, copy.n, copy.values)
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <FormFrame
      title="ข้อมูลร้าน"
      subtitle={
        archived('shopExtendedInfo')
          ? 'ชื่อร้าน เบอร์ติดต่อ ช่องทางติดต่อ และที่อยู่เซิร์ฟเวอร์'
          : 'ชื่อร้าน เบอร์ติดต่อ ช่องทางติดต่อ เวลาทำการ และที่อยู่เซิร์ฟเวอร์'
      }
      backTo="/shop/settings"
      state={online ? 'ready' : 'phoneOffline'}
      save={{
        label: 'บันทึก',
        busyText: 'กำลังบันทึก…',
        busy,
        error: problem,
        disabled: customers.state !== 'ready' || !online,
        onSave: () => void press(),
      }}
    >
      <div className="shop-stack">
        <TextField label="ชื่อร้าน" value={name} onChange={setName} disabled={busy} autoComplete="off" />
        <TextField
          label="เบอร์ร้าน"
          value={phone}
          onChange={setPhone}
          error={phoneErr}
          disabled={busy}
          inputMode="tel"
          autoComplete="off"
        />
        <TextArea
          label="ข้อความถึงลูกค้า"
          value={contact}
          onChange={setContact}
          placeholder="เช่น เปิดทุกวัน 09:00–18:00 หรือรายละเอียดอื่น"
          help="พิมพ์ได้หลายบรรทัด ขึ้นบรรทัดใหม่ได้ตามต้องการ"
          disabled={busy}
          rows={4}
        />
        <TextField
          label="Facebook"
          value={facebook}
          onChange={setFacebook}
          placeholder="ลิงก์เพจ เช่น https://facebook.com/..."
          help="ใส่ลิงก์เพจหรือชื่อเพจ ลูกค้ากดเปิดได้"
          disabled={busy}
          autoComplete="off"
        />
        <TextField
          label="Line"
          value={line}
          onChange={setLine}
          placeholder="LINE ID หรือลิงก์ เช่น @fishtank"
          help="ใส่ LINE ID หรือลิงก์ ลูกค้ากดเพิ่มเพื่อนได้"
          disabled={busy}
          autoComplete="off"
        />
        {!archived('shopExtendedInfo') && (
          <>
            <TextField
              label="เวลาเปิดร้าน"
              value={hours}
              onChange={setHours}
              placeholder="เช่น 08:30–17:30 น. (จันทร์–เสาร์)"
              disabled={busy}
              autoComplete="off"
            />
            <TextField
              label="เรื่องอันตรายนอกเวลา"
              value={afterHours}
              onChange={setAfterHours}
              placeholder="เช่น โทรด่วนได้ตลอด 24 ชม."
              disabled={busy}
              autoComplete="off"
            />
          </>
        )}
        <TextField
          label="ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด"
          value={server}
          onChange={setServer}
          help="ใส่ในหน้าเว็บของบอร์ดตอนผูกบอร์ด เช่น ชื่อโดเมนหรือ IP"
          disabled={busy}
          autoComplete="off"
        />

        {customers.state === 'error' && (
          <div className="shop-stack">
            <Note level="bad">โหลดรายชื่อลูกค้าไม่สำเร็จ จึงยังบันทึกไม่ได้ เพราะต้องคัดลอกข้อมูลร้านไปที่ลูกค้าทุกราย</Note>
            <div>
              <Button variant="secondary" size="sm" full={false} onClick={customers.retry}>
                ลองอีกครั้ง
              </Button>
            </div>
          </div>
        )}
        {customers.state === 'loading' && (
          <p className="shop-cap" role="status">
            กำลังโหลดรายชื่อลูกค้า…
          </p>
        )}

        {copy && copy.n > 0 && (
          <div className="shop-stack">
            <p className="shop-cap" role="status">{`คัดลอกไปที่ลูกค้า ${copy.done}/${copy.n} ราย`}</p>
            <div
              className="shop-pbar"
              role="progressbar"
              aria-label="คัดลอกไปที่ลูกค้า"
              aria-valuemin={0}
              aria-valuemax={copy.n}
              aria-valuenow={copy.done}
            >
              <i style={{ width: `${Math.round((copy.done / copy.n) * 100)}%` }} />
            </div>
          </div>
        )}

        {copy && copy.failed.length > 0 && !busy && (
          <div className="shop-stack">
            <Note level="warn">{`ยังคัดลอกไม่ได้ ${copy.failed.length} ราย: ${copy.failed.map((c) => c.title).join(', ')}`}</Note>
            <div>
              <Button variant="secondary" size="sm" full={false} disabled={!online} onClick={() => void retryCopy()}>
                ลองเฉพาะรายที่ยังไม่ได้
              </Button>
            </div>
          </div>
        )}

        <Note level="info">
          {archived('shopExtendedInfo')
            ? 'ลูกค้าทุกรายเห็นชื่อร้าน เบอร์ และช่องทางติดต่อนี้ในแอป (ไม่ส่งคำสั่งไปที่บอร์ด)'
            : 'ลูกค้าทุกรายเห็นชื่อร้าน เบอร์ ช่องทางติดต่อ และเวลาทำการนี้ในแอป (ไม่ส่งคำสั่งไปที่บอร์ด)'}
        </Note>
      </div>
    </FormFrame>
  )
}

/** `/shop/settings/info` (owner only): edits shop profile (`shop_info` contact channels/hours/afterHours) and copies to customers. */
export function ShopInfoEditPanel() {
  const tb = useTb()
  const online = useOnline()
  const shop = useShopProfile()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })

  const list: CustomersState = {
    state: customers.isError && !customers.data ? 'error' : customers.data ? 'ready' : 'loading',
    list: customers.data ?? [],
    retry: () => void customers.refetch(),
  }

  const state: FrameState = shop.error
    ? 'loadError'
    : shop.loading || !shop.profile
      ? 'loading'
      : !online
        ? 'phoneOffline'
        : 'ready'

  if (state !== 'ready' && state !== 'phoneOffline') {
    return (
      <FormFrame
        title="ข้อมูลร้าน"
        subtitle={
          archived('shopExtendedInfo')
            ? 'ชื่อร้าน เบอร์ติดต่อ ช่องทางติดต่อ และที่อยู่เซิร์ฟเวอร์'
            : 'ชื่อร้าน เบอร์ติดต่อ ช่องทางติดต่อ เวลาทำการ และที่อยู่เซิร์ฟเวอร์'
        }
        backTo="/shop/settings"
        state={state}
        onRetry={shop.retry}
        save={{ label: 'บันทึก', busy: false, error: null, disabled: true, onSave: () => {} }}
      >
        <div />
      </FormFrame>
    )
  }

  return <ShopInfoForm profile={shop.profile!} customers={list} online={online} />
}
