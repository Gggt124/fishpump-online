// Boards จ3 (computer) and จ6 (phone): who the customers are, how their ponds are, and adding one.
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { countLevels, lastSeenText } from '@/domain/overview'
import { useShopPonds, type ShopPond } from '@/shop/useShopPonds'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { LoadError, Splash } from '@/app/theme'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Toast } from '@/ui/legacy/Toast'
import { useWide } from '@/ui/legacy/useWide'
import { InviteDrawer } from './InviteDrawer'
import { InviteRecoveryView, useInviteRecovery } from './inviteRecovery'
import { ShopShell } from './ShopShell'
import { useAddCustomer } from './useAddCustomer'
import { qk, qkRoot } from '@/app/queryKeys'

/** not read yet: no status and no failure either */
const isLoading = (p: ShopPond) => !p.view && !p.failed

interface Row {
  customer: Customer
  /** null while the accounts are still being read */
  users: AppUser[] | null
  ponds: ShopPond[]
}

const waiting = (r: Row) => !!r.users && r.users.length > 0 && r.users.every((u) => !u.activated)

function secondLine(r: Row): string {
  const { customer: c, users } = r
  if (users === null) return 'กำลังโหลดบัญชี…'
  if (waiting(r)) return 'รอเปิดลิงก์เชิญ'
  if (users.length > 1) return `${users.length} บัญชี`
  const email = users[0]?.email ?? c.email
  return [email, c.phone].filter(Boolean).join(' · ') || 'ยังไม่มีบัญชี'
}

function lastLogin(r: Row): number | null {
  const ts = (r.users ?? []).map((u) => u.lastLoginTs).filter((t): t is number => t !== null)
  return ts.length ? Math.max(...ts) : null
}

function Status({ ponds }: { ponds: ShopPond[] }) {
  if (ponds.length === 0) return <span className="none">ยังไม่มีบ่อ</span>
  const c = countLevels(ponds.filter((p) => !isLoading(p)))
  if (c.bad > 0) return <span className="st bad"><Icon name="alert" size={15} />{c.bad} ต้องแก้</span>
  if (ponds.some(isLoading)) return <span className="st"><Icon name="loader" size={15} />กำลังอ่านสถานะ</span>
  if (c.off > 0) return <span className="st off"><Icon name="wifioff" size={15} />ติดต่อไม่ได้</span>
  if (c.warn > 0) return <span className="st warn"><Icon name="temp" size={15} />ต้องดู</span>
  return <span className="st ok"><Icon name="check" size={15} />ปกติ</span>
}

function Seen({ ts, now, loaded }: { ts: number | null; now: number; loaded: boolean }) {
  if (!loaded) return <span className="none">กำลังโหลด…</span>
  return ts === null ? <span className="none">ยังไม่เคยเข้า</span> : <>{lastSeenText(ts, now)}</>
}

function Resend({ row, busy, onPress }: { row: Row; busy: boolean; onPress: () => void }) {
  return (
    <Button variant="secondary" small busy={busy} busyText="กำลังส่ง…" onClick={onPress} aria-label={`ส่งลิงก์อีกครั้ง ${row.customer.title}`}>
      ส่งลิงก์อีกครั้ง
    </Button>
  )
}

function matches(r: Row, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  const { customer: c } = r
  return [c.title, c.phone ?? '', c.email ?? '', ...(r.users ?? []).map((u) => u.email)].some((t) => t.toLowerCase().includes(needle))
}

export function CustomersScreen() {
  const tb = useTb()
  const wide = useWide()
  const shop = useShopPonds()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const accounts = useQueries({
    queries: (customers.data ?? []).map((c) => ({ queryKey: qk.customerUsers(c.id), queryFn: () => tb.customerUsers(c.id) })),
  })
  const [q, setQ] = useState('')
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const recovery = useInviteRecovery(
    (message) => setToast(message),
    () => void qc.invalidateQueries({ queryKey: qkRoot('customer-users') }),
  )
  const flow = useAddCustomer((message) => {
    setAdding(false)
    setToast(message)
  })
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(t)
  }, [toast])

  if (customers.isError || shop.error) {
    return (
      <ShopShell page="customers" title="ลูกค้า">
        <LoadError title="โหลดรายชื่อลูกค้าไม่สำเร็จ" onRetry={() => { void customers.refetch(); shop.retry() }} />
      </ShopShell>
    )
  }
  if (customers.isPending || shop.loading) return <ShopShell page="customers" title="ลูกค้า"><Splash /></ShopShell>

  const now = Date.now()
  const rows: Row[] = (customers.data ?? []).map((c, i) => ({
    customer: c,
    users: accounts[i]?.data ?? null,
    ponds: shop.ponds.filter((p) => p.customerId === c.id),
  }))
  const pondCount = rows.reduce((n, r) => n + r.ponds.length, 0)
  const shown = rows.filter((r) => matches(r, q))
  const free = shop.ponds.filter((p) => p.customerId === null)

  const resend = (r: Row) => {
    const target = r.users?.find((u) => !u.activated)
    if (target) void recovery.resend(target.id, target.email)
  }
  const pending = (r: Row) => r.users?.find((u) => !u.activated)
  const recovering = rows.find((r) => r.users?.some((u) => u.id === recovery.state?.id))

  const search = (
    <label className="search">
      <span className="sr-only">ค้นหาชื่อ เบอร์ หรืออีเมล</span>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อ เบอร์ หรืออีเมล" />
    </label>
  )
  const close = () => setAdding(false)
  const drawer = adding && <InviteDrawer wide={wide} flow={flow} free={free} onClose={close} />
  const empty = rows.length === 0
    ? <p className="note">ยังไม่มีลูกค้า กดเพิ่มลูกค้าเพื่อเชิญคนแรก</p>
    : shown.length === 0 ? <p className="note" role="status">ไม่พบลูกค้าที่ค้นหา</p> : null
  const messages = (
    <>
      {recovering && <InviteRecoveryView state={recovery.state} id={recovery.state?.id ?? ''} who="ลูกค้า" label={recovering.customer.title} onCopy={() => void recovery.copy()} />}
      {toast && <Toast>{toast}</Toast>}
    </>
  )
  const sub = `${rows.length} ราย · ${pondCount} บ่อ`

  if (wide) {
    return (
      <ShopShell
        page="customers"
        title="ลูกค้า"
        sub={sub}
        actions={
          <>
            {search}
            <Button variant="primary" small onClick={() => setAdding(true)} disabled={adding}><Icon name="plus" size={20} />เพิ่มลูกค้า</Button>
          </>
        }
      >
        {messages}
        <div className="split">
          <section className="panel" aria-label="รายชื่อลูกค้า">
            {empty ?? (
              <div className="wx">
                <table className="tbl cust">
                  <thead><tr><th>ลูกค้า</th><th>บ่อ</th><th>สถานะบ่อ</th><th>เข้าแอปล่าสุด</th><th><span className="sr-only">ส่งลิงก์</span></th></tr></thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={r.customer.id}>
                        <td><b>{r.customer.title}</b><small>{secondLine(r)}</small></td>
                        <td>{r.ponds.length} บ่อ</td>
                        <td><Status ponds={r.ponds} /></td>
                        <td><Seen ts={lastLogin(r)} now={now} loaded={r.users !== null} /></td>
                        <td>{waiting(r) && <Resend row={r} busy={recovery.state?.id === pending(r)?.id && !!recovery.state?.busy} onPress={() => resend(r)} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {drawer}
        </div>
      </ShopShell>
    )
  }

  return (
    <ShopShell
      page="customers"
      title="ลูกค้า"
      sub={sub}
      actions={<button type="button" className="ibtn" aria-label="เพิ่มลูกค้า" onClick={() => setAdding(true)}><Icon name="plus" size={22} /></button>}
    >
      {messages}
      {search}
      {empty ?? (
        <div className="list">
          {shown.map((r) => (
            <div className="row cust" key={r.customer.id}>
              <span className="rt">
                <b>{r.customer.title}</b>
                <small>{secondLine(r)}</small>
                <span className="meta">
                  <Status ponds={r.ponds} />
                  <span className="when">{r.ponds.length} บ่อ · เข้าแอป <Seen ts={lastLogin(r)} now={now} loaded={r.users !== null} /></span>
                </span>
              </span>
              {waiting(r) && <Resend row={r} busy={recovery.state?.id === pending(r)?.id && !!recovery.state?.busy} onPress={() => resend(r)} />}
            </div>
          ))}
        </div>
      )}
      {drawer}
    </ShopShell>
  )
}
