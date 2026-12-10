// Board จ8 and the shop's own details: name, technician phone, server, who may do what, technician accounts. Owner only.
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { avatarLetters, copyToCustomers, isYes, ROLE_ROWS } from '@/domain/roles'
import { CUSTOMERS_KEY } from '@/shop/queryKeys'
import { failText } from '@/shop/failText'
import { useShopProfile } from '@/shop/useShopProfile'
import { useSession } from '@/app/session'
import type { AppUser, Customer, ShopProfile } from '@/tb/client'
import { useTb } from '@/tb/context'
import { LoadError, Splash } from '@/app/theme'
import { Button } from '@/ui/Button'
import { Icon, type IconName } from '@/ui/Icon'
import { Toast } from '@/ui/Toast'
import { Input, Note, useFlash } from './parts'
import { ShopShell } from './ShopShell'
import { ADMINS_KEY, TechnicianAccounts } from './TechnicianAccounts'

const PHONE = /^[0-9\s-]*$/
const clean = (s: string): string | null => s.trim() || null

interface Customers {
  state: 'loading' | 'error' | 'ready'
  list: Customer[]
  retry(): void
}

/** how far the copy to the customers got: `failed` are the ones a retry still has to do */
interface Copy {
  n: number
  done: number
  failed: Customer[]
  /** what was saved: a retry sends this, not what has been typed since */
  values: { name: string | null; phone: string | null }
}

function ProfileForm({ profile, customers }: { profile: ShopProfile; customers: Customers }) {
  const tb = useTb()
  const shop = useShopProfile()
  const [name, setName] = useState(profile.name ?? '')
  const [phone, setPhone] = useState(profile.phone ?? '')
  const [server, setServer] = useState(profile.server ?? '')
  const [phoneErr, setPhoneErr] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [copy, setCopy] = useState<Copy | null>(null)
  const [done, flash] = useFlash()
  const running = useRef(false)

  /** copies to `list` one by one; `before` is how many were done already */
  const copyTo = async (list: Customer[], n: number, values: Copy['values']) => {
    const before = n - list.length
    setCopy({ n, done: before, failed: [], values })
    const r = await copyToCustomers(tb, list.map((c) => c.id), values, (d) => setCopy((c) => (c ? { ...c, done: before + d } : c)))
    const failed = list.filter((c) => r.failed.includes(c.id))
    setCopy({ n, done: n - failed.length, failed, values })
    if (failed.length === 0) flash()
  }

  const press = async () => {
    if (running.current) return
    const bad = PHONE.test(phone) ? undefined : 'เบอร์ใส่ได้เฉพาะตัวเลข ขีด และช่องว่าง'
    setPhoneErr(bad)
    if (bad || customers.state !== 'ready') return
    running.current = true
    setBusy(true)
    setProblem(null)
    setCopy(null)
    try {
      const values = { name: clean(name), phone: clean(phone) }
      try {
        await shop.save({ ...values, server: clean(server) })
      } catch (e) {
        setProblem(`บันทึกไม่สำเร็จ ${failText(e)}`)
        return
      }
      if (customers.list.length > 0) await copyTo(customers.list, customers.list.length, values)
      else flash()
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  const retry = async () => {
    if (running.current || !copy) return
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
    <>
    <section className="panel" aria-labelledby="shop-t">
      <div className="ph2"><h2 id="shop-t">ข้อมูลร้าน</h2></div>
      <div className="pbody">
        <Input label="ชื่อร้าน">
          {(a) => <input id={a.id} className="inp" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
        </Input>
        <Input label="เบอร์ช่าง" error={phoneErr}>
          {(a) => <input id={a.id} className="inp" type="text" inputMode="tel" value={phone} disabled={busy} onChange={(e) => setPhone(e.target.value)} aria-invalid={a.invalid} aria-describedby={a.describedBy} autoComplete="off" />}
        </Input>
        <Input label="ที่อยู่เซิร์ฟเวอร์สำหรับบอร์ด" hint="ใส่ในหน้าเว็บของบอร์ดตอนผูกบอร์ด เช่น ชื่อโดเมนหรือ IP">
          {(a) => <input id={a.id} className="inp" value={server} disabled={busy} onChange={(e) => setServer(e.target.value)} aria-describedby={a.describedBy} autoComplete="off" autoCapitalize="off" spellCheck={false} />}
        </Input>
        {customers.state === 'error' && (
          <>
            <Note level="bad" alert text="โหลดรายชื่อลูกค้าไม่สำเร็จ จึงยังบันทึกไม่ได้ เพราะต้องคัดลอกชื่อและเบอร์ไปที่ลูกค้าทุกราย" />
            <Button variant="secondary" small onClick={customers.retry}>ลองอีกครั้ง</Button>
          </>
        )}
        {customers.state === 'loading' && <p className="none" role="status">กำลังโหลดรายชื่อลูกค้า…</p>}
        {problem && <Note level="bad" alert text={problem} />}
        {copy && copy.n > 0 && (
          <div>
            <p role="status">คัดลอกไปที่ลูกค้า {copy.done}/{copy.n} ราย</p>
            <progress className="pg" value={copy.done} max={copy.n} aria-label="คัดลอกไปที่ลูกค้า" />
          </div>
        )}
        {copy && copy.failed.length > 0 && !busy && (
          <>
            <Note level="warn" alert text={`ยังคัดลอกไม่ได้ ${copy.failed.length} ราย: ${copy.failed.map((c) => c.title).join(', ')}`} />
            <Button variant="secondary" onClick={() => void retry()}>ลองเฉพาะรายที่ยังไม่ได้</Button>
          </>
        )}
        <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" disabled={customers.state !== 'ready'} onClick={() => void press()}>บันทึก</Button>
      </div>
    </section>
    {done && <Toast>บันทึกแล้ว ลูกค้าทุกรายเห็นชื่อร้านและเบอร์ใหม่</Toast>}
    </>
  )
}

/** up to four circles with a first letter, then "+n" */
function Circles({ letters }: { letters: string[] }) {
  const shown = letters.slice(0, 4)
  return (
    <div className="av" aria-hidden="true">
      {shown.map((l, i) => <span key={i}>{l}</span>)}
      {letters.length > 4 && <span className="more">+{letters.length - 4}</span>}
    </div>
  )
}

function Count({ icon, tone, title, count, failed, letters }: { icon: IconName; tone: string; title: string; count: string | null; failed: boolean; letters: string[] }) {
  return (
    <div className="kpi rl">
      <div className="who">
        <span className={`circ c48 ${tone}`}><Icon name={icon} size={22} /></span>
        <div><b>{title}</b><span>{failed ? 'อ่านไม่ได้' : (count ?? 'กำลังโหลด…')}</span></div>
      </div>
      <Circles letters={letters} />
    </div>
  )
}

function Roles({ admins, customers, ponds, adminsFailed, customersFailed, retry }: { admins: AppUser[] | null; customers: Customer[] | null; ponds: number | null; adminsFailed: boolean; customersFailed: boolean; retry: () => void }) {
  const owners = admins?.filter((u) => u.role === 'owner') ?? []
  const techs = admins?.filter((u) => u.role === 'technician') ?? []
  let last = ''
  return (
    <>
      <div className="phd"><div><h2 id="roles-t">ใครทำอะไรได้บ้าง</h2><p>แบ่งตามบัญชีของแต่ละคน ช่างทุกคนได้สิทธิ์เท่ากัน</p></div></div>
      <div className="kpis">
        <Count icon="shield" tone="bg-brand" title="เจ้าของร้าน" count={admins ? `${owners.length} คน` : null} failed={adminsFailed} letters={owners.map(avatarLetters)} />
        <Count icon="cpu" tone="pad grd" title="ช่าง" count={admins ? `${techs.length} คน` : null} failed={adminsFailed} letters={techs.map(avatarLetters)} />
        <Count
          icon="users"
          tone="pad pump"
          title="ลูกค้า"
          count={customers && ponds !== null ? `${customers.length} ราย · ${ponds} บ่อ` : null}
          failed={customersFailed}
          letters={(customers ?? []).map((c) => avatarLetters({ firstName: c.title, email: '' }))}
        />
      </div>
      {(adminsFailed || customersFailed) && (
        <div className="acts"><Button variant="secondary" small onClick={retry}>ลองอีกครั้ง</Button></div>
      )}
      <section className="panel" aria-labelledby="roles-t">
        <div className="wx">
          <table className="pm" aria-label="สิทธิ์ของแต่ละคน">
            <thead><tr><th scope="col">สิ่งที่ทำได้</th><th scope="col">เจ้าของร้าน</th><th scope="col">ช่าง</th><th scope="col">ลูกค้า</th></tr></thead>
            <tbody>
              {ROLE_ROWS.flatMap((r) => {
                const head = r.group !== last ? [<tr className="grp" key={`g-${r.group}`}><td colSpan={4}>{r.group}</td></tr>] : []
                last = r.group
                return [
                  ...head,
                  <tr key={r.text}>
                    <td>{r.text}{r.hint && <small>{r.hint}</small>}</td>
                    {[r.owner, r.technician, r.customer].map((cell, i) => (
                      <td key={i}>
                        <span className={isYes(cell) ? 'st ok' : 'st off'}><Icon name={isYes(cell) ? 'check' : 'x'} size={15} />{cell}</span>
                      </td>
                    ))}
                  </tr>,
                ]
              })}
            </tbody>
          </table>
        </div>
      </section>
      <Note icon="shield" text="ค่าที่อันตรายส่งถึงบอร์ดได้ทางเดียว คือผ่านบัญชีของร้าน และบอร์ดไม่รับค่าที่เกินขีดปลอดภัยไม่ว่าใครตั้ง ทุกการแก้ค่าถูกบันทึกว่าใครทำเมื่อไร" />
    </>
  )
}

export function ShopSettingsScreen() {
  const tb = useTb()
  const { user } = useSession()
  const shop = useShopProfile()
  const customers = useQuery({ queryKey: CUSTOMERS_KEY, queryFn: () => tb.listCustomers() })
  const admins = useQuery({ queryKey: ADMINS_KEY, queryFn: () => tb.tenantAdmins() })
  const devices = useQuery({ queryKey: ['shop-devices', user?.id], queryFn: () => tb.listShopDevices(), enabled: !!user })

  const list: Customers = {
    state: customers.isError && !customers.data ? 'error' : customers.data ? 'ready' : 'loading',
    list: customers.data ?? [],
    retry: () => void customers.refetch(),
  }
  const ponds = devices.data ? devices.data.filter((d) => d.customerId !== null).length : null

  let details
  if (shop.error) details = <LoadError title="โหลดข้อมูลร้านไม่สำเร็จ" onRetry={shop.retry} />
  else if (shop.loading || !shop.profile) details = <Splash />
  else details = <ProfileForm profile={shop.profile} customers={list} />

  return (
    <ShopShell page="settings" title="ตั้งค่าร้าน">
      {details}
      <Roles
        admins={admins.data ?? null}
        customers={customers.data ?? null}
        ponds={ponds}
        adminsFailed={admins.isError && !admins.data}
        customersFailed={(customers.isError && !customers.data) || (devices.isError && !devices.data)}
        retry={() => {
          if (admins.isError) void admins.refetch()
          if (customers.isError) void customers.refetch()
          if (devices.isError) void devices.refetch()
        }}
      />
      <TechnicianAccounts
        admins={admins.data ?? []}
        loading={admins.isPending && !admins.isError}
        error={admins.isError && !admins.data}
        retry={() => void admins.refetch()}
      />
    </ShopShell>
  )
}
