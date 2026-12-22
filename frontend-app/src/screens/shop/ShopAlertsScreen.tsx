import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAlerts } from '@/alerts/useAlerts'
import { PageFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { useOnline } from '@/app/useOnline'
import type { AlertView } from '@/domain/alerts'
import { clockText } from '@/domain/format'
import { useShopPonds } from '@/shop/useShopPonds'
import { useTb } from '@/tb/context'
import { pondName } from '@/tb/queries'
import { StatusChip, type BadgeLevel } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { DataTable, type DataTableColumn } from '@/ui/DataTable'
import { Empty } from '@/ui/Feedback'
import { FilterChip } from '@/ui/FilterChip'
import { type IconName, type Tone } from '@/ui/Icon'
import { Inspector } from '@/ui/Inspector'
import { List, ListRow, OptionRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Sheet } from '@/ui/Sheet'
import { Tabs } from '@/ui/Tabs'
import { NotifyPrefsSections } from '../alerts/NotifyPrefsSections'
import { ShopAlertDetailPanel, type ShopDeviceCustomer } from './ShopAlertDetailPanel'

type ShopAlertsTab = 'feed' | 'channels'
type SevFilter = 'bad' | 'warn' | 'info' | null

const SEV_LABEL: Record<Exclude<SevFilter, null>, string> = {
  bad: 'อันตราย',
  warn: 'เตือน',
  info: 'ข้อมูล',
}

const LEVEL_ICON: Record<AlertView['level'], IconName> = { bad: 'bad', warn: 'warn', info: 'info' }
const LEVEL_TONE: Record<AlertView['level'], Tone> = { bad: 'bad', warn: 'warn', info: 'blue' }

type FeedRow = {
  key: string
  alarmId: string
  active: boolean
  unread: boolean
  title: string
  sub: string
  when: string
  chipLevel: BadgeLevel
  chipText: string
}

/** Shop Alerts screen (`/shop/alerts`, `/shop/alerts/:alarmId`, and `?tab=channels`). */
export function ShopAlertsScreen() {
  const layout = useLayout()
  const phone = layout === 'phone'
  const navigate = useNavigate()
  const { alarmId: paramId } = useParams()
  const [searchParams] = useSearchParams()
  const online = useOnline()
  const tb = useTb()
  const { user } = useSession()
  const { bell, popover } = useShopBellPopover()

  const a = useAlerts()
  const shop = useShopPonds()
  const customers = useQuery({
    queryKey: qk.customers(),
    queryFn: () => tb.listCustomers(),
    enabled: !!user,
  })

  const customerById = new Map((customers.data ?? []).map((c) => [c.id, c]))
  const customerByDevice: Record<string, ShopDeviceCustomer> = {}
  for (const p of shop.ponds) {
    const c = p.customerId ? customerById.get(p.customerId) : undefined
    customerByDevice[p.id] = {
      title: c?.title ?? p.customerTitle ?? null,
      phone: c?.phone ?? null,
    }
  }

  const tab: ShopAlertsTab = !paramId && searchParams.get('tab') === 'channels' ? 'channels' : 'feed'

  if (phone && paramId) {
    return <ShopAlertDetailPanel alarmId={paramId} customerByDevice={customerByDevice} />
  }

  const unackedShopCount = a.active.filter((v) => v.shopAck === null).length
  const frameState: FrameState =
    tab === 'feed'
      ? a.error
        ? 'loadError'
        : a.loading
          ? 'loading'
          : !online
            ? 'phoneOffline'
            : 'ready'
      : !online
        ? 'phoneOffline'
        : 'ready'

  return (
    <PageFrame
      title="แจ้งเตือน"
      description={phone ? undefined : 'ร้านได้เรื่องของทุกบ่อ · ใครกดรับทราบก่อน คนอื่นเห็นว่ามีคนรับแล้ว'}
      state={frameState}
      onRetry={a.refetch}
      bell={bell}
    >
      {popover}
      <div className="al-stack">
        <Tabs
          label="หมวดแจ้งเตือน"
          value={tab}
          onChange={(next) => navigate(next === 'channels' ? '/shop/alerts?tab=channels' : '/shop/alerts')}
          tabs={[
            { value: 'feed', text: 'เรื่องแจ้ง', count: unackedShopCount > 0 ? unackedShopCount : undefined },
            { value: 'channels', text: 'ตั้งค่าแจ้งของฉัน' },
          ]}
        />
        {tab === 'feed' ? (
          <ShopAlertsFeed
            a={a}
            selectedId={paramId ?? null}
            customerByDevice={customerByDevice}
          />
        ) : (
          <ShopChannelsTab />
        )}
      </div>
    </PageFrame>
  )
}

function ShopAlertsFeed({
  a,
  selectedId,
  customerByDevice,
}: {
  a: ReturnType<typeof useAlerts>
  selectedId: string | null
  customerByDevice: Record<string, ShopDeviceCustomer>
}) {
  const layout = useLayout()
  const phone = layout === 'phone'
  const desk = layout === 'desk'
  const navigate = useNavigate()

  const [pondId, setPondId] = useState<string | null>(null)
  const [sev, setSev] = useState<SevFilter>(null)
  const [pondSheet, setPondSheet] = useState(false)
  const [sevSheet, setSevSheet] = useState(false)
  const [deskDismissed, setDeskDismissed] = useState(false)

  const filteredActive = a.active.filter((v) => (!pondId || v.deviceId === pondId) && (!sev || v.level === sev))
  const unackedShop = filteredActive.filter((v) => v.shopAck === null)
  const ackedShop = filteredActive.filter((v) => v.shopAck !== null)
  const filteredCleared = a.clearedItems.filter((c) => (!pondId || c.deviceId === pondId) && (!sev || c.level === sev))

  const clearFilters = () => {
    setPondId(null)
    setSev(null)
  }
  const isFiltered = pondId !== null || sev !== null
  const pondLabel = pondId ? pondName(a.ponds.find((p) => p.id === pondId) ?? { id: pondId, name: pondId, label: null }) : 'ทุกบ่อ'
  const sevLabel = sev ? SEV_LABEL[sev] : 'ทุกระดับ'

  const subWithCustomer = (deviceId: string, baseSub: string): string => {
    const cust = customerByDevice[deviceId]?.title
    return cust ? `${cust} · ${baseSub}` : baseSub
  }

  const filterBar = (
    <div className="chips">
      <FilterChip label="บ่อ" text={pondLabel} selected={pondId !== null} onClick={() => setPondSheet(true)} />
      <FilterChip label="ระดับ" text={sevLabel} selected={sev !== null} onClick={() => setSevSheet(true)} />
      {isFiltered && (
        <Button variant="link" size="sm" onClick={clearFilters}>
          ล้างตัวกรอง
        </Button>
      )}
    </div>
  )

  const sheets = (
    <>
      <Sheet open={pondSheet} onClose={() => setPondSheet(false)} title="ดูบ่อไหน">
        <div role="radiogroup" aria-label="ดูบ่อไหน" className="al-stack">
          <OptionRow
            icon="pond"
            tone="blue"
            title="ทุกบ่อ"
            selected={pondId === null}
            onSelect={() => {
              setPondId(null)
              setPondSheet(false)
            }}
          />
          {a.ponds.map((p) => {
            const lvl = p.view?.level ?? 'off'
            const tone: Tone = lvl === 'bad' ? 'bad' : lvl === 'warn' ? 'warn' : lvl === 'off' ? 'off' : 'guard'
            return (
              <OptionRow
                key={p.id}
                icon="pond"
                tone={tone}
                title={pondName(p)}
                detail={customerByDevice[p.id]?.title ?? undefined}
                selected={pondId === p.id}
                onSelect={() => {
                  setPondId(p.id)
                  setPondSheet(false)
                }}
              />
            )
          })}
        </div>
      </Sheet>
      <Sheet open={sevSheet} onClose={() => setSevSheet(false)} title="ดูระดับไหน">
        <div role="radiogroup" aria-label="ดูระดับไหน" className="al-stack">
          <OptionRow
            title="ทุกระดับ"
            selected={sev === null}
            onSelect={() => {
              setSev(null)
              setSevSheet(false)
            }}
          />
          <OptionRow
            icon="bad"
            tone="bad"
            title="อันตราย"
            selected={sev === 'bad'}
            onSelect={() => {
              setSev('bad')
              setSevSheet(false)
            }}
          />
          <OptionRow
            icon="warn"
            tone="warn"
            title="เตือน"
            selected={sev === 'warn'}
            onSelect={() => {
              setSev('warn')
              setSevSheet(false)
            }}
          />
          <OptionRow
            icon="info"
            tone="blue"
            title="ข้อมูล"
            selected={sev === 'info'}
            onSelect={() => {
              setSev('info')
              setSevSheet(false)
            }}
          />
        </div>
      </Sheet>
    </>
  )

  const historyErrorBlock = a.historyError && (
    <div className="al-stack">
      <Note level="bad">โหลดประวัติไม่สำเร็จ</Note>
      <div>
        <Button variant="secondary" size="sm" onClick={a.refetchHistory}>
          ลองอีกครั้ง
        </Button>
      </div>
    </div>
  )

  const footerNote = <p className="al-cap">ทุกบ่อของร้านในรายการเดียว · เก็บย้อนหลัง 90 วัน</p>

  if (phone) {
    const nothingAtAll = a.active.length === 0 && a.history.length === 0 && !a.historyError
    const filterEmpty = isFiltered && unackedShop.length === 0 && ackedShop.length === 0 && filteredCleared.length === 0

    return (
      <div className="al-stack">
        {(a.active.length > 0 || a.history.length > 0) && filterBar}
        {nothingAtAll ? (
          <Empty
            icon="ok"
            tone="guard"
            title="ไม่มีเรื่องค้าง"
            detail="ถ้ามีเรื่องใหม่ แอปจะส่งเข้า Telegram ของคุณทันที"
          />
        ) : filterEmpty ? (
          <Empty
            icon="tune"
            tone="idle"
            title="ไม่มีเรื่องตามตัวกรองนี้"
            action={{ label: 'ล้างตัวกรอง', onClick: clearFilters }}
          />
        ) : (
          <>
            {a.active.length === 0 && (
              <Empty
                icon="ok"
                tone="guard"
                title="ไม่มีเรื่องค้าง"
                detail="ถ้ามีเรื่องใหม่ แอปจะส่งเข้า Telegram ของคุณทันที"
              />
            )}
            {unackedShop.length > 0 && (
              <section className="al-sec" aria-label={`ยังไม่มีใครรับทราบ · ${unackedShop.length}`}>
                <SectionHeader title={`ยังไม่มีใครรับทราบ · ${unackedShop.length}`} />
                <List>
                  {unackedShop.map((v) => (
                    <ListRow
                      key={v.id}
                      icon={LEVEL_ICON[v.level]}
                      tone={LEVEL_TONE[v.level]}
                      unread
                      title={v.title}
                      detail={subWithCustomer(v.deviceId, v.sub)}
                      trailing="chevron"
                      onClick={() => navigate(`/shop/alerts/${v.id}`)}
                    />
                  ))}
                </List>
              </section>
            )}
            {(ackedShop.length > 0 || filteredCleared.length > 0 || a.historyError) && (
              <section className="al-sec" aria-label="รับทราบแล้ว">
                <SectionHeader title="รับทราบแล้ว" note="เก็บเรื่องย้อนหลัง 90 วัน" />
                {historyErrorBlock}
                {(ackedShop.length > 0 || filteredCleared.length > 0) && (
                  <List>
                    {ackedShop.map((v) => (
                      <ListRow
                        key={v.id}
                        icon="ok"
                        tone="guard"
                        lit={false}
                        unread={false}
                        title={v.title}
                        detail={
                          v.shopAck
                            ? `${subWithCustomer(v.deviceId, v.sub)} · รับทราบโดย ${v.shopAck.name}`
                            : subWithCustomer(v.deviceId, v.sub)
                        }
                        trailing="chevron"
                        onClick={() => navigate(`/shop/alerts/${v.id}`)}
                      />
                    ))}
                    {filteredCleared.map((c) => (
                      <ListRow
                        key={`clr:${c.id}`}
                        icon="ok"
                        tone="guard"
                        lit={false}
                        unread={false}
                        title={c.row.title}
                        detail={`${subWithCustomer(c.deviceId, c.row.sub)} · ${c.row.when}`}
                        trailing="chevron"
                        onClick={() => navigate(`/shop/alerts/${c.id}`)}
                      />
                    ))}
                  </List>
                )}
                {a.hasMore && (
                  <div className="al-foot">
                    <Button variant="secondary" size="sm" onClick={a.showMore}>
                      โหลดเพิ่ม
                    </Button>
                  </div>
                )}
              </section>
            )}
            {footerNote}
          </>
        )}
        {sheets}
      </div>
    )
  }

  // Narrow & Desktop DataTable + Inspector / Drawer layout
  const toFeedRow = (v: AlertView, kind: 'unacked' | 'ack'): FeedRow => ({
    key: v.id,
    alarmId: v.id,
    active: true,
    unread: kind === 'unacked',
    title: v.title,
    sub: kind === 'ack' && v.shopAck
      ? `${subWithCustomer(v.deviceId, v.sub)} · รับทราบโดย ${v.shopAck.name}`
      : subWithCustomer(v.deviceId, v.sub),
    when: clockText(v.since),
    chipLevel: kind === 'ack' ? 'ok' : v.level === 'bad' ? 'bad' : v.level === 'warn' ? 'warn' : 'blue',
    chipText: kind === 'ack' ? 'ร้านรับทราบแล้ว' : SEV_LABEL[v.level],
  })

  const tableRows: FeedRow[] = [
    ...unackedShop.map((v) => toFeedRow(v, 'unacked')),
    ...ackedShop.map((v) => toFeedRow(v, 'ack')),
    ...filteredCleared.map((c) => ({
      key: `clr:${c.id}`,
      alarmId: c.id,
      active: false,
      unread: false,
      title: c.row.title,
      sub: subWithCustomer(
        c.deviceId,
        c.row.pond && !c.row.sub.includes(c.row.pond) ? [c.row.pond, c.row.sub].filter(Boolean).join(' · ') : c.row.sub,
      ),
      when: c.row.when,
      chipLevel: 'ok' as const,
      chipText: 'ปกติแล้ว',
    })),
  ]

  const groups = [
    ...(unackedShop.length > 0
      ? [{ title: `ยังไม่มีใครรับทราบ · ${unackedShop.length}`, keys: unackedShop.map((v) => v.id) }]
      : []),
    ...(ackedShop.length > 0 || filteredCleared.length > 0
      ? [
          {
            title: 'รับทราบแล้ว',
            note: 'เก็บเรื่องย้อนหลัง 90 วัน',
            keys: [...ackedShop.map((v) => v.id), ...filteredCleared.map((c) => `clr:${c.id}`)],
          },
        ]
      : []),
  ]

  const columns: DataTableColumn<FeedRow>[] = [
    {
      key: 'title',
      header: 'เรื่อง · บ่อ · ตอนนี้',
      width: 'minmax(0,1fr)',
      render: (r) => (
        <span className="al-tcell">
          {r.unread && <span className="dot" aria-label="ยังไม่มีใครรับทราบ" />}
          <span className="al-tcell-txt">
            <b>{r.title}</b>
            <small>{r.sub}</small>
          </span>
        </span>
      ),
    },
    { key: 'level', header: 'ระดับ', width: '9.5rem', render: (r) => <StatusChip level={r.chipLevel}>{r.chipText}</StatusChip> },
    { key: 'when', header: 'เวลา', width: '6rem', align: 'end', render: (r) => <span className="num">{r.when}</span> },
  ]

  const effectiveId = selectedId ?? (desk && !deskDismissed ? tableRows.find((r) => r.active)?.alarmId ?? null : null)
  const selectedView = effectiveId ? a.active.find((v) => v.id === effectiveId) : undefined
  const selectedCleared = effectiveId ? a.clearedItems.find((c) => c.id === effectiveId) : undefined
  const inspTitle = selectedView?.title ?? selectedCleared?.row.title ?? 'รายละเอียด'
  const selectedRowKey = tableRows.find((r) => r.alarmId === effectiveId)?.key

  const openRow = (r: FeedRow) => {
    setDeskDismissed(false)
    navigate(`/shop/alerts/${r.alarmId}`)
  }

  const closeInspector = () => {
    if (desk) setDeskDismissed(true)
    if (selectedId) navigate('/shop/alerts')
  }

  const tableBlock = (
    <div className="al-stack">
      {(a.active.length > 0 || a.history.length > 0) && filterBar}
      <DataTable
        title="เรื่องแจ้ง"
        count={tableRows.length > 0 ? `${tableRows.length} เรื่อง` : undefined}
        columns={columns}
        rows={tableRows}
        rowKey={(r) => r.key}
        groups={groups}
        selectedKey={selectedRowKey}
        onRowClick={openRow}
        empty={
          isFiltered ? (
            <Empty icon="tune" tone="idle" title="ไม่มีเรื่องตามตัวกรองนี้" action={{ label: 'ล้างตัวกรอง', onClick: clearFilters }} />
          ) : (
            <Empty
              icon="ok"
              tone="guard"
              title="ไม่มีเรื่องค้าง"
              detail="ถ้ามีเรื่องใหม่ แอปจะส่งเข้า Telegram ของคุณทันที"
            />
          )
        }
      />
      {historyErrorBlock}
      {a.hasMore && (
        <div className="al-foot">
          <Button variant="secondary" size="sm" onClick={a.showMore}>
            โหลดเพิ่ม
          </Button>
        </div>
      )}
      {footerNote}
    </div>
  )

  return (
    <>
      {desk && effectiveId ? (
        <div className="shop-insp-split">
          {tableBlock}
          <Inspector title={inspTitle} onClose={closeInspector}>
            <ShopAlertDetailPanel key={effectiveId} alarmId={effectiveId} customerByDevice={customerByDevice} />
          </Inspector>
        </div>
      ) : (
        <>
          {tableBlock}
          {!desk && effectiveId && (
            <Inspector title={inspTitle} onClose={closeInspector}>
              <ShopAlertDetailPanel key={effectiveId} alarmId={effectiveId} customerByDevice={customerByDevice} />
            </Inspector>
          )}
        </>
      )}
      {sheets}
    </>
  )
}

export function ShopChannelsTab({ telegramTo = '/shop/alerts/telegram' }: { telegramTo?: string }) {
  return <NotifyPrefsSections audience="shop" telegramTo={telegramTo} />
}
