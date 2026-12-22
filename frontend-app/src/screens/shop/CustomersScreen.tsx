// F Customers screen (/shop/customers & /shop/customers/:userId):
// phone uses List + ListRow -> DetailFrame; narrow uses DataTable + Drawer; desk uses DataTable + Inspector.
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { archived } from '@/app/features'
import { PageFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk, qkRoot } from '@/app/queryKeys'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { useOnline } from '@/app/useOnline'
import { countLevels, lastSeenText } from '@/domain/overview'
import { useShopPonds, type ShopPond } from '@/shop/useShopPonds'
import type { AppUser, Customer } from '@/tb/client'
import { useTb } from '@/tb/context'
import { Avatar } from '@/ui/Avatar'
import { StatusChip, type BadgeLevel } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { DataTable, type DataTableColumn } from '@/ui/DataTable'
import { Empty } from '@/ui/Feedback'
import type { IconName, Tone } from '@/ui/Icon'
import { Inspector } from '@/ui/Inspector'
import { List, ListRow, SectionHeader } from '@/ui/List'
import { StatusWord } from '@/ui/StatusWord'
import { SearchField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'
import { CustomerDetailPanel, primaryUserOf, type CustomerRow } from './CustomerDetailPanel'
import { InviteDrawer, MemberInviteDrawer } from './InviteDrawer'
import { InviteRecoveryView, useInviteRecovery } from './inviteRecovery'
import { useAddCustomer } from './useAddCustomer'

const isLoadingPond = (p: ShopPond) => !p.view && !p.failed

function waiting(r: CustomerRow, peopleArchived: boolean): boolean {
  if (peopleArchived) {
    const p = primaryUserOf(r.users)
    return !!p && !p.activated
  }
  return !!r.users && r.users.length > 0 && r.users.every((u) => !u.activated)
}

function secondLine(r: CustomerRow, peopleArchived: boolean): string {
  const { customer: c, users } = r
  if (users === null) return 'กำลังโหลดบัญชี…'
  if (waiting(r, peopleArchived)) return 'รอเปิดลิงก์เชิญ'
  if (!peopleArchived && users.length > 1) return `${users.length} บัญชี`
  const primary = peopleArchived ? primaryUserOf(users) : users[0]
  const email = primary?.email ?? c.email
  return [email, c.phone].filter(Boolean).join(' · ') || 'ยังไม่มีบัญชี'
}

function lastLogin(r: CustomerRow, peopleArchived: boolean): number | null {
  if (peopleArchived) return primaryUserOf(r.users)?.lastLoginTs ?? null
  const ts = (r.users ?? []).map((u) => u.lastLoginTs).filter((t): t is number => t !== null)
  return ts.length ? Math.max(...ts) : null
}

function matches(r: CustomerRow, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  const { customer: c } = r
  return [c.title, c.phone ?? '', c.email ?? '', ...(r.users ?? []).map((u) => u.email)].some((t) =>
    t.toLowerCase().includes(needle),
  )
}

function pondSummary(r: CustomerRow): { level: BadgeLevel | null; icon: IconName; tone: Tone; text: string; loading: boolean } {
  if (r.ponds.length === 0) return { level: null, icon: 'user', tone: 'off', text: 'ยังไม่มีบ่อ', loading: false }
  const settled = r.ponds.filter((p) => !isLoadingPond(p))
  const c = countLevels(settled)
  if (c.bad > 0) return { level: 'bad', icon: 'bad', tone: 'bad', text: `${c.bad} ต้องแก้`, loading: false }
  if (r.ponds.some(isLoadingPond)) return { level: null, icon: 'clock', tone: 'off', text: 'กำลังอ่านสถานะ', loading: true }
  if (c.off > 0) return { level: 'off', icon: 'cloudx', tone: 'off', text: 'ติดต่อไม่ได้', loading: false }
  if (c.warn > 0) return { level: 'warn', icon: 'warn', tone: 'warn', text: `${c.warn} ต้องดู`, loading: false }
  return { level: 'ok', icon: 'ok', tone: 'guard', text: 'ปกติ', loading: false }
}

function phoneRowLook(r: CustomerRow, peopleArchived: boolean): { icon: IconName; tone: Tone; statusText: string } {
  if (waiting(r, peopleArchived)) return { icon: 'mail', tone: 'warn', statusText: 'รอเปิดลิงก์เชิญ' }
  const s = pondSummary(r)
  if (r.ponds.length === 0) return { icon: 'user', tone: 'blue', statusText: s.text }
  if (s.loading) return { icon: 'clock', tone: 'off', statusText: s.text }
  return { icon: s.icon, tone: s.tone, statusText: s.text }
}

function StatusCell({ row }: { row: CustomerRow }) {
  const s = pondSummary(row)
  if (s.loading) return <StatusWord level="off" icon="clock">{s.text}</StatusWord>
  if (!s.level) return <span className="shop-val-stale">{s.text}</span>
  return <StatusChip level={s.level} icon={s.icon}>{s.text}</StatusChip>
}

function SeenCell({ ts, now, loaded }: { ts: number | null; now: number; loaded: boolean }) {
  if (!loaded) return <span className="shop-val-stale">กำลังโหลด…</span>
  if (ts === null) return <span className="shop-val-stale">ยังไม่เคยเข้า</span>
  return <span className="shop-cell-sub num">{lastSeenText(ts, now)}</span>
}

export function CustomersScreen() {
  const tb = useTb()
  const qc = useQueryClient()
  const layout = useLayout()
  const phone = layout === 'phone'
  const desk = layout === 'desk'
  const peopleArchived = archived('pondPeople')
  const navigate = useNavigate()
  const { userId: paramId } = useParams()
  const online = useOnline()
  const toast = useToast()
  const { bell, popover } = useShopBellPopover()

  const shop = useShopPonds()
  const customers = useQuery({ queryKey: qk.customers(), queryFn: () => tb.listCustomers() })
  const accounts = useQueries({
    queries: (customers.data ?? []).map((c) => ({ queryKey: qk.customerUsers(c.id), queryFn: () => tb.customerUsers(c.id) })),
  })

  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [invitingMember, setInvitingMember] = useState<{ customer: Customer; hasOwner: boolean } | null>(null)
  const [deskDismissed, setDeskDismissed] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  const recovery = useInviteRecovery(
    (message) => toast.show(message, { level: 'done' }),
    () => void qc.invalidateQueries({ queryKey: qkRoot('customer-users') }),
  )
  const flow = useAddCustomer((message) => {
    setAdding(false)
    toast.show(message, { level: 'done' })
  })

  const rows: CustomerRow[] = (customers.data ?? []).map((c, i) => ({
    customer: c,
    users: (accounts[i]?.data as AppUser[] | undefined) ?? null,
    ponds: shop.ponds.filter((p) => p.customerId === c.id),
  }))

  const pondCount = rows.reduce((n, r) => n + r.ponds.length, 0)
  const shown = rows.filter((r) => matches(r, q))
  const free = shop.ponds.filter((p) => p.customerId === null)
  const sub = `${rows.length} ราย · ${pondCount} บ่อ`

  const hasError = customers.isError || shop.error
  const isLoading = customers.isPending || shop.loading
  const retryAll = () => {
    void customers.refetch()
    shop.retry()
  }

  // Phone sub-route: /shop/customers/:userId
  if (phone && paramId) {
    return (
      <>
        <CustomerDetailPanel
          customerId={paramId}
          rows={rows}
          allPonds={shop.ponds}
          loading={isLoading}
          error={hasError}
          onRetry={retryAll}
          now={now}
          onInviteMember={(customer, hasOwner) => setInvitingMember({ customer, hasOwner })}
        />
        <MemberInviteDrawer
          customer={invitingMember?.customer ?? null}
          hasOwner={invitingMember?.hasOwner ?? true}
          singleAccount={peopleArchived}
          initialName={peopleArchived ? invitingMember?.customer.title : undefined}
          initialEmail={peopleArchived ? (invitingMember?.customer.email ?? '') : undefined}
          onClose={() => setInvitingMember(null)}
        />
      </>
    )
  }

  const frameState: FrameState = hasError ? 'loadError' : isLoading ? 'loading' : !online ? 'phoneOffline' : 'ready'

  const pendingUser = (r: CustomerRow) => {
    if (peopleArchived) {
      const p = primaryUserOf(r.users)
      return p && !p.activated ? p : undefined
    }
    return r.users?.find((u) => !u.activated)
  }
  const recovering = rows.find((r) => r.users?.some((u) => u.id === recovery.state?.id))

  const searchBar = (
    <SearchField
      label="ค้นหาชื่อ เบอร์ หรืออีเมล"
      value={q}
      onChange={setQ}
      onClear={() => setQ('')}
      placeholder="ค้นหาชื่อ เบอร์ หรืออีเมล"
    />
  )

  const overlays = (
    <>
      <InviteDrawer open={adding} flow={flow} free={free} onClose={() => setAdding(false)} />
      <MemberInviteDrawer
        customer={invitingMember?.customer ?? null}
        hasOwner={invitingMember?.hasOwner ?? true}
        singleAccount={peopleArchived}
        initialName={peopleArchived ? invitingMember?.customer.title : undefined}
        initialEmail={peopleArchived ? (invitingMember?.customer.email ?? '') : undefined}
        onClose={() => setInvitingMember(null)}
      />
      {popover}
    </>
  )

  if (phone) {
    return (
      <PageFrame title="ลูกค้า" bell={bell} state={frameState} onRetry={retryAll}>
        <div className="shop-stack">
          {searchBar}
          {rows.length === 0 ? (
            <Card>
              <Empty
                icon="users"
                tone="blue"
                title="ยังไม่มีลูกค้า"
                detail="กดเพิ่มลูกค้าเพื่อเชิญคนแรก"
                action={{ label: 'เพิ่มลูกค้า', onClick: () => setAdding(true) }}
              />
            </Card>
          ) : (
            <>
              <SectionHeader
                title={sub}
                action={{ label: 'เพิ่มลูกค้า', icon: 'add', onClick: () => setAdding(true) }}
              />
              {shown.length === 0 ? (
                <Card>
                  <Empty icon="search" tone="off" title="ไม่พบลูกค้าที่ค้นหา" detail="ลองค้นด้วยชื่อ เบอร์โทร หรืออีเมล" />
                </Card>
              ) : (
                <List>
                  {shown.map((r) => {
                    const look = phoneRowLook(r, peopleArchived)
                    const detail = `${r.ponds.length} บ่อ · ${look.statusText}`
                    return (
                      <ListRow
                        key={r.customer.id}
                        icon={look.icon}
                        tone={look.tone}
                        lit={look.tone !== 'off'}
                        title={r.customer.title}
                        detail={detail}
                        trailing="chevron"
                        onClick={() => navigate(`/shop/customers/${r.customer.id}`)}
                      />
                    )
                  })}
                </List>
              )}
              <p className="shop-cap">ลูกค้าเปิดบัญชีเองจากลิงก์ที่ร้านส่งให้ ร้านไม่เห็นรหัสผ่านของลูกค้า</p>
            </>
          )}
        </div>
        {overlays}
      </PageFrame>
    )
  }

  const columns: Array<DataTableColumn<CustomerRow>> = [
    {
      key: 'customer',
      header: 'ลูกค้า',
      width: 'minmax(11rem, 2fr)',
      render: (r) => (
        <div className="shop-cust-cell">
          <Avatar name={r.customer.title} size={32} />
          <div className="shop-cell-stack">
            <span className="shop-cell-title">{r.customer.title}</span>
            <span className="shop-cell-sub">{secondLine(r, peopleArchived)}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'ponds',
      header: 'บ่อ',
      width: '4.5rem',
      render: (r) => <span className="num">{`${r.ponds.length} บ่อ`}</span>,
    },
    {
      key: 'status',
      header: 'สถานะ',
      width: 'minmax(7.5rem, 1.2fr)',
      render: (r) => <StatusCell row={r} />,
    },
    {
      key: 'seen',
      header: 'เข้าแอปล่าสุด',
      width: '6.5rem',
      hideNarrow: true,
      render: (r) => <SeenCell ts={lastLogin(r, peopleArchived)} now={now} loaded={r.users !== null} />,
    },
    {
      key: 'actions',
      header: 'ส่งลิงก์',
      width: 'auto',
      align: 'end',
      render: (r) => {
        const target = pendingUser(r)
        if (!waiting(r, peopleArchived) || !target) return null
        return (
          <Button
            variant="secondary"
            size="sm"
            busy={recovery.state?.id === target.id && recovery.state.busy}
            busyText="กำลังส่ง…"
            aria-label={`ส่งลิงก์อีกครั้ง ${r.customer.title}`}
            onClick={() => void recovery.resend(target.id, target.email)}
          >
            ส่งลิงก์อีกครั้ง
          </Button>
        )
      },
    },
  ]

  const matchedByParam = paramId
    ? rows.find((r) => r.customer.id === paramId || r.users?.some((u) => u.id === paramId))
    : undefined
  const selectedRow = matchedByParam ?? (desk && !deskDismissed && !paramId ? shown[0] : undefined)
  const showInspector = !!paramId || !!selectedRow
  const inspectorTitle = selectedRow?.customer.title ?? 'รายละเอียดลูกค้า'

  const openCustomer = (r: CustomerRow) => {
    setDeskDismissed(false)
    navigate(`/shop/customers/${r.customer.id}`)
  }

  const closeInspector = () => {
    if (desk) setDeskDismissed(true)
    if (paramId) navigate('/shop/customers')
  }

  const tableBlock = (
    <div className="shop-stack">
      {recovering && (
        <InviteRecoveryView
          state={recovery.state}
          id={recovery.state?.id ?? ''}
          who="ลูกค้า"
          label={recovering.customer.title}
          onCopy={() => void recovery.copy()}
          variant="secondary"
        />
      )}
      {searchBar}
      {rows.length === 0 ? (
        <Card>
          <Empty
            icon="users"
            tone="blue"
            title="ยังไม่มีลูกค้า"
            detail="กดเพิ่มลูกค้าเพื่อเชิญคนแรก"
            action={{ label: 'เพิ่มลูกค้า', onClick: () => setAdding(true) }}
          />
        </Card>
      ) : (
        <>
          <DataTable
            title="รายชื่อลูกค้า"
            count={shown.length !== rows.length ? `${shown.length} จาก ${rows.length} ราย` : `${rows.length} ราย`}
            columns={columns}
            rows={shown}
            rowKey={(r) => r.customer.id}
            selectedKey={selectedRow?.customer.id}
            onRowClick={openCustomer}
            empty={<Empty icon="search" tone="off" title="ไม่พบลูกค้าที่ค้นหา" detail="ลองค้นด้วยชื่อ เบอร์โทร หรืออีเมล" />}
          />
          <p className="shop-cap">ลูกค้าเปิดบัญชีเองจากลิงก์ที่ร้านส่งให้ ร้านไม่เห็นรหัสผ่านของลูกค้า</p>
        </>
      )}
    </div>
  )

  const inspectorPanel = showInspector && (
    <Inspector title={inspectorTitle} onClose={closeInspector}>
      <CustomerDetailPanel
        customerId={paramId ?? selectedRow?.customer.id ?? ''}
        rows={rows}
        allPonds={shop.ponds}
        loading={false}
        error={false}
        onRetry={retryAll}
        now={now}
        onInviteMember={(customer, hasOwner) => setInvitingMember({ customer, hasOwner })}
      />
    </Inspector>
  )

  return (
    <PageFrame
      title="ลูกค้า"
      description={rows.length > 0 ? sub : undefined}
      actions={
        <Button variant="primary" icon="add" onClick={() => setAdding(true)} disabled={adding}>
          เพิ่มลูกค้า
        </Button>
      }
      bell={bell}
      state={frameState}
      onRetry={retryAll}
    >
      {desk && showInspector ? (
        <div className="shop-insp-split">
          {tableBlock}
          {inspectorPanel}
        </div>
      ) : (
        <>
          {tableBlock}
          {!desk && inspectorPanel}
        </>
      )}
      {overlays}
    </PageFrame>
  )
}
