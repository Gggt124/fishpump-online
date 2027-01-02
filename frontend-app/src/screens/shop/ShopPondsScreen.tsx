import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ackShopAlert } from '@/alerts/ack'
import { useAlerts } from '@/alerts/useAlerts'
import { PageFrame } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { qk, qkRoot, STALE_TIME } from '@/app/queryKeys'
import { useSession } from '@/app/session'
import { useShopBellPopover } from '@/app/shells/shopChrome'
import { useOnline } from '@/app/useOnline'
import type { AlertView } from '@/domain/alerts'
import { explainError } from '@/domain/errors'
import { agoText, clockText } from '@/domain/format'
import { compareVersion } from '@/domain/ota'
import { countLevels, lastSeenText, levelOf, matchSearch, shopOrder } from '@/domain/overview'
import type { Level } from '@/domain/pond'
import { useShopPonds, type ShopPond } from '@/shop/useShopPonds'
import { useTb } from '@/tb/context'
import { Badge, StatusChip } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { DataTable, type DataTableColumn } from '@/ui/DataTable'
import { Empty, Skeleton } from '@/ui/Feedback'
import { FilterTile } from '@/ui/FilterChip'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { List, ListRow, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { StatusWord } from '@/ui/StatusWord'
import { SearchField } from '@/ui/TextField'
import { useToast } from '@/ui/Toast'

const FILTERS: Array<{ level: Level; label: string }> = [
  { level: 'bad', label: 'อันตราย' },
  { level: 'warn', label: 'เตือน' },
  { level: 'off', label: 'ไม่ตอบ' },
  { level: 'ok', label: 'ปกติ' },
]

const STATUS_WORD: Record<Level, string> = {
  bad: 'อันตราย',
  warn: 'เตือน',
  off: 'ไม่ตอบ',
  ok: 'ปกติ',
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

const ALERT_ICON: Record<AlertView['level'], IconName> = {
  bad: 'bad',
  warn: 'warn',
  info: 'info',
}

const ALERT_TONE: Record<AlertView['level'], Tone> = {
  bad: 'bad',
  warn: 'warn',
  info: 'blue',
}

const COLLAPSE_NORMAL_LIMIT = 5
const ATTENTION_PANEL_LIMIT = 5
const RECENT_EVENTS_LIMIT = 6
const NO_SENSOR_VALUE = 'ยังไม่ได้ค่าจากบอร์ด'

function isPendingSnapshot(p: ShopPond): boolean {
  return !p.view && !p.failed
}

function settledLevel(p: ShopPond): Level | null {
  return isPendingSnapshot(p) ? null : levelOf(p)
}

function isValueOld(p: ShopPond): boolean {
  const v = p.view
  return !!v && (v.stale || !v.online || v.linkLost)
}

function statusLine(p: ShopPond, now: number): string {
  if (p.failed) return 'อ่านสถานะไม่ได้'
  if (!p.view) return 'กำลังอ่านสถานะ'
  if (p.view.level === 'off') return `ติดต่อไม่ได้ ${lastSeenText(p.lastSeen, now)}`
  if (p.view.level === 'ok') return 'ปกติ'
  return p.view.level === 'bad' ? p.view.title : p.view.detail
}

function readingNode(p: ShopPond, kind: 'temp' | 'ph'): ReactNode {
  if (!p.view) return <span className="shop-val-stale">{p.failed ? 'อ่านไม่ได้' : 'กำลังอ่าน'}</span>
  const g = p.view[kind]
  if (g.value === null) return <span className="shop-val-stale">{NO_SENSOR_VALUE}</span>
  const text = kind === 'temp' ? `${g.value.toFixed(1)}°` : g.value.toFixed(1)
  if (isValueOld(p)) return <span className="shop-val-stale num">{`${text} ค่าเก่า`}</span>
  return <span className={g.level === 'warn' ? 'shop-val-warn num' : 'num'}>{text}</span>
}

function phoneReadingText(p: ShopPond, kind: 'temp' | 'ph'): string {
  if (!p.view) return kind === 'temp' ? '—' : 'pH —'
  const g = p.view[kind]
  if (g.value === null) return NO_SENSOR_VALUE
  return kind === 'temp' ? `${g.value.toFixed(1)}°` : `pH ${g.value.toFixed(1)}`
}

function statusCellNode(p: ShopPond, now: number): ReactNode {
  if (p.failed) return <StatusChip level="off">อ่านสถานะไม่ได้</StatusChip>
  if (!p.view) return <StatusWord level="off" icon="clock">กำลังอ่านสถานะ</StatusWord>
  const level = levelOf(p)
  const sub =
    level === 'ok'
      ? 'ทุกค่าอยู่ในช่วง'
      : level === 'off'
        ? `ไม่ตอบ ${lastSeenText(p.lastSeen, now)}`
        : p.view.level === 'bad'
          ? p.view.title
          : p.view.detail
  return (
    <div className="shop-cell-stack">
      <StatusChip level={level} icon={LEVEL_ICON[level]}>
        {STATUS_WORD[level]}
      </StatusChip>
      <span className="shop-cell-sub">{sub}</span>
    </div>
  )
}

function pumpCellNode(p: ShopPond): ReactNode {
  if (!p.view) return <span className="shop-val-stale">{p.failed ? 'ไม่ทราบ' : 'กำลังอ่าน'}</span>
  if (p.view.level === 'off') return <span className="shop-val-stale">ไม่ทราบ</span>
  const cls = p.view.dryRunLocked ? 'shop-val-bad' : p.view.pump.level === 'ok' ? 'shop-val-ok' : undefined
  return <span className={cls}>{p.view.pump.state}</span>
}

function OutdatedFirmwareBanner({ newest, outdatedCount, onUpdate }: {
  newest: string
  outdatedCount: number
  onUpdate: () => void
}) {
  return (
    <div className="shop-fw-banner" role="region" aria-label="อัปเดตเฟิร์มแวร์">
      <span className="rico">
        <Icon name="dl" size={22} style="duo" tone="blue" />
      </span>
      <span className="rtx">
        <b className="rt">{`บอร์ดรุ่นใหม่ ${newest}`}</b>
        <span className="rd">{`ยังเป็นรุ่นเก่า ${outdatedCount} บ่อ`}</span>
      </span>
      <Button variant="secondary" size="sm" onClick={onUpdate}>
        อัปเดต
        <Icon name="right" size={16} />
      </Button>
    </div>
  )
}

function AttentionPanel({ unacked, ackingId, now, online, onAck }: {
  unacked: AlertView[]
  ackingId: string | null
  now: number
  online: boolean
  onAck: (id: string) => void
}) {
  const navigate = useNavigate()
  const shown = unacked.slice(0, ATTENTION_PANEL_LIMIT)

  return (
    <Card
      title={`ต้องดูตอนนี้ · ${unacked.length}`}
      aside={
        unacked.length > 0 ? (
          <Button variant="link" size="sm" onClick={() => navigate('/shop/alerts')}>
            ทั้งหมด
            <Icon name="right" size={16} />
          </Button>
        ) : undefined
      }
    >
      {shown.length === 0 ? (
        <Empty icon="ok" tone="guard" title="ไม่มีเรื่องค้าง" detail="ทุกเรื่องมีคนรับทราบแล้ว" />
      ) : (
        <div className="shop-alert-list">
          {shown.map((a) => (
            <div key={a.id} className="shop-alert-item">
              <span className="rico">
                <Icon name={ALERT_ICON[a.level]} size={20} style="duo" tone={ALERT_TONE[a.level]} />
              </span>
              <div className="rtx">
                <span className="rt">{a.title}</span>
                <span className="rd">{`${a.pondName} · ${agoText(now - a.since)}`}</span>
                <div className="shop-alert-acts">
                  <Link to={`/shop/pond/${a.deviceId}`} className="btn btns btnsm">
                    เปิดบ่อ
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!online}
                    busy={ackingId === a.id}
                    busyText="กำลังบันทึก…"
                    onClick={() => onAck(a.id)}
                  >
                    รับทราบ
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

function RecentEventsPanel({ alerts }: { alerts: ReturnType<typeof useAlerts> }) {
  const items = [
    ...[...alerts.active]
      .sort((a, b) => b.since - a.since)
      .map((v) => ({
        key: `a-${v.id}`,
        at: v.since,
        icon: ALERT_ICON[v.level],
        tone: ALERT_TONE[v.level],
        title: `${v.pondName} · ${v.title}`,
        detail: `${clockText(v.since)} · ${v.shopAck ? 'ร้านรับทราบแล้ว' : v.acked ? 'รับทราบแล้ว' : 'ยังไม่แก้'}`,
      })),
    ...alerts.history.map((h, i) => ({
      key: `h-${i}-${h.at}`,
      at: h.at,
      icon: 'ok' as IconName,
      tone: 'guard' as Tone,
      title: `${h.pond} · ${h.title}`,
      detail: `${h.when} · ปกติ`,
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT_EVENTS_LIMIT)

  return (
    <Card title="เหตุการณ์ล่าสุด · ทุกบ่อ">
      {alerts.error || (items.length === 0 && alerts.historyError) ? (
        <Note level="bad">โหลดเหตุการณ์ไม่สำเร็จ</Note>
      ) : alerts.loading || (items.length === 0 && alerts.clearedLoading) ? (
        <div className="shop-stack">
          <Skeleton w="100%" h={36} />
          <Skeleton w="100%" h={36} />
        </div>
      ) : items.length === 0 ? (
        <Empty icon="clock" tone="off" title="ยังไม่มีเหตุการณ์" />
      ) : (
        <div className="shop-event-list">
          {items.map((item) => (
            <div key={item.key} className="shop-event-item">
              <span className="rico">
                <Icon name={item.icon} size={18} style="duo" tone={item.tone} />
              </span>
              <span className="rtx">
                <span className="rt">{item.title}</span>
                <span className="rd">{item.detail}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

/** Phase 5 Shop Ponds Overview (`/shop`): FilterTiles, phone grouped List, and narrow/desk DataTable + side panels. */
export function ShopPondsScreen() {
  const layout = useLayout()
  const phone = layout === 'phone'
  const navigate = useNavigate()
  const tb = useTb()
  const qc = useQueryClient()
  const { user } = useSession()
  const online = useOnline()
  const toast = useToast()
  const { bell, popover } = useShopBellPopover()

  const shop = useShopPonds()
  const alerts = useAlerts()
  const packages = useQuery({
    queryKey: qk.fwPackages(),
    queryFn: () => tb.firmwarePackages(),
    staleTime: STALE_TIME.static,
  })

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Level | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [ackingId, setAckingId] = useState<string | null>(null)

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  const newestFw = packages.data?.[0]?.version ?? null
  const outdatedCount = newestFw
    ? shop.ponds.filter((p) => p.fw !== null && compareVersion(p.fw, newestFw) < 0).length
    : 0

  const settledPonds = shop.ponds.filter((p) => !isPendingSnapshot(p))
  const counts = countLevels(settledPonds)
  const customerCount = new Set(shop.ponds.map((p) => p.customerId).filter((c) => c !== null)).size
  const ordered = shopOrder(shop.ponds)
  const searched = phone ? ordered.filter((p) => matchSearch(p, query)) : ordered
  const filtered = filter ? searched.filter((p) => settledLevel(p) === filter) : searched
  const pendingPonds = filtered.filter((p) => isPendingSnapshot(p))
  const attentionPonds = filtered.filter((p) => {
    const lvl = settledLevel(p)
    return lvl !== null && lvl !== 'ok'
  })
  const normalPonds = filtered.filter((p) => settledLevel(p) === 'ok')

  const unackedAlerts = alerts.active.filter((a) => a.shopAck === null)

  const handleShopAck = async (alarmId: string) => {
    if (ackingId || !user) return
    const raw = alerts.raw[alarmId]
    if (!raw) return
    setAckingId(alarmId)
    try {
      const res = await ackShopAlert(tb, raw, {
        id: user.id,
        name: user.firstName ?? user.email ?? 'ร้าน',
      })
      if (res.ok) {
        await Promise.all([
          qc.invalidateQueries({ queryKey: qkRoot('alarms') }),
          qc.invalidateQueries({ queryKey: qkRoot('ponds') }),
        ])
        toast.show('รับทราบแล้ว', { level: 'done' })
      } else {
        toast.show(explainError(res.error).text, { level: 'bad' })
      }
    } finally {
      setAckingId(null)
    }
  }

  const toggleFilter = (level: Level) => {
    setFilter((prev) => (prev === level ? null : level))
  }

  const frameState = shop.error
    ? 'loadError'
    : shop.loading
      ? 'loading'
      : !online
        ? 'phoneOffline'
        : 'ready'

  const columns: Array<DataTableColumn<ShopPond>> = [
    {
      key: 'pond',
      header: 'บ่อ',
      width: 'minmax(6.5rem, 1.4fr)',
      render: (p) => (
        <div className="shop-cell-stack">
          <span className="shop-cell-title">{p.name}</span>
          <span className="shop-cell-sub">{p.customerTitle ?? 'ยังไม่มีลูกค้า'}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'สถานะ',
      width: 'minmax(7rem, 1.5fr)',
      render: (p) => statusCellNode(p, now),
    },
    {
      key: 'temp',
      header: 'น้ำ',
      width: '3.25rem',
      align: 'end',
      render: (p) => readingNode(p, 'temp'),
    },
    {
      key: 'ph',
      header: 'pH',
      width: '2.75rem',
      align: 'end',
      render: (p) => readingNode(p, 'ph'),
    },
    {
      key: 'pump',
      header: 'ปั๊มน้ำ',
      width: '4.25rem',
      render: (p) => pumpCellNode(p),
    },
    {
      key: 'seen',
      header: 'ติดต่อล่าสุด',
      width: '4.75rem',
      hideNarrow: true,
      render: (p) => <span className="shop-cell-sub">{lastSeenText(p.lastSeen, now)}</span>,
    },
    {
      key: 'fw',
      header: 'รุ่นบอร์ด',
      width: '5.75rem',
      hideNarrow: true,
      render: (p) => {
        const isOld = newestFw !== null && p.fw !== null && compareVersion(p.fw, newestFw) < 0
        return (
          <span className="shop-fw-cell num">
            <span>{p.fw ?? '–'}</span>
            {isOld && <Badge level="blue">เก่า</Badge>}
          </span>
        )
      },
    },
  ]

  const renderPhoneRow = (p: ShopPond) => {
    const level = levelOf(p)
    const icon: IconName = !p.view && !p.failed ? 'clock' : LEVEL_ICON[level]
    const tone: Tone = !p.view && !p.failed ? 'off' : LEVEL_TONE[level]
    const missingBoth = !!p.view && p.view.temp.value === null && p.view.ph.value === null
    const baseDetail = `${p.customerTitle ?? 'ยังไม่มีลูกค้า'} · ${statusLine(p, now)}`
    return (
      <ListRow
        key={p.id}
        icon={icon}
        tone={tone}
        lit={tone !== 'off'}
        title={p.name}
        detail={
          missingBoth ? (
            <>
              <span className="shop-pond-line">{baseDetail}</span>
              <span className="shop-pond-line">{NO_SENSOR_VALUE}</span>
            </>
          ) : (
            baseDetail
          )
        }
        trailing={
          missingBoth ? (
            'chevron'
          ) : (
            <span className="shop-pond-vals">
              <span className="shop-pond-vcol">
                <b className="num">{phoneReadingText(p, 'temp')}</b>
                <span className="num">{phoneReadingText(p, 'ph')}</span>
              </span>
              <Icon name="right" size={16} />
            </span>
          )
        }
        onClick={() => navigate(`/shop/pond/${p.id}`)}
      />
    )
  }

  const filterBar = (
    <div className="shop-filter-bar" role="group" aria-label="กรองตามสถานะ">
      {FILTERS.map((f) => (
        <FilterTile
          key={f.level}
          level={f.level}
          count={counts[f.level]}
          text={f.label}
          unit="บ่อ"
          selected={filter === f.level}
          onClick={() => toggleFilter(f.level)}
        />
      ))}
    </div>
  )

  const fwBanner =
    newestFw && outdatedCount > 0 ? (
      <OutdatedFirmwareBanner
        newest={newestFw}
        outdatedCount={outdatedCount}
        onUpdate={() => navigate('/shop/settings/firmware')}
      />
    ) : null

  const emptyPonds = (
    <Card>
      <Empty
        icon="pond"
        tone="temp"
        title="ยังไม่มีบ่อ"
        detail="เพิ่มบ่อเพื่อผูกบอร์ดตัวแรก แล้วมอบให้ลูกค้าดูแลเอง"
        action={{ label: 'เพิ่มบ่อ', onClick: () => navigate('/shop/add') }}
      />
    </Card>
  )

  const hasQuery = query.trim().length > 0
  const hasFilter = filter !== null
  const noMatchEmpty =
    hasQuery && hasFilter ? (
      <div className="empty" role="status">
        <Icon name="search" size={34} style="line" tone="off" />
        <b><Phrases text="ไม่พบบ่อที่ค้นหา" /></b>
        <span><Phrases text="ลองล้างตัวกรองหรือเปลี่ยนคำค้น" /></span>
        <div className="shop-empty-acts">
          <Button variant="secondary" full={false} onClick={() => setFilter(null)}>
            ดูทุกบ่อ
          </Button>
          <Button variant="secondary" full={false} onClick={() => setQuery('')}>
            ล้างคำค้น
          </Button>
        </div>
      </div>
    ) : hasFilter ? (
      <Empty
        icon="pond"
        tone="off"
        title="ไม่มีบ่อในสถานะนี้"
        detail="ลองเลือกสถานะอื่นหรือดูทุกบ่อ"
        action={{ label: 'ดูทุกบ่อ', onClick: () => setFilter(null) }}
      />
    ) : (
      <Empty
        icon="search"
        tone="off"
        title="ไม่พบบ่อที่ค้นหา"
        detail="ลองค้นด้วยชื่อลูกค้า ชื่อบ่อ หรือชื่อบอร์ด"
      />
    )

  const visibleNormal = showAll || normalPonds.length <= COLLAPSE_NORMAL_LIMIT
    ? normalPonds
    : normalPonds.slice(0, COLLAPSE_NORMAL_LIMIT)

  return (
    <PageFrame
      title={phone ? 'บ่อ' : 'บ่อทั้งหมด'}
      description={!phone && shop.ponds.length > 0 ? `${shop.ponds.length} บ่อ · ลูกค้า ${customerCount} ราย · อัปเดตเมื่อ ${lastSeenText(shop.updatedAt, now)}` : undefined}
      actions={
        !phone && !shop.loading && !shop.error && shop.ponds.length > 0 ? (
          <Button variant="primary" icon="add" onClick={() => navigate('/shop/add')}>
            เพิ่มบ่อ
          </Button>
        ) : undefined
      }
      bell={bell}
      state={frameState}
      onRetry={shop.retry}
    >
      {shop.ponds.length === 0 ? (
        emptyPonds
      ) : phone ? (
        <div className="shop-stack">
          <SearchField
            label="ค้นหาบ่อ ลูกค้า หรือชื่อบอร์ด"
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาบ่อ ลูกค้า หรือบอร์ด"
            onClear={() => setQuery('')}
          />
          {filterBar}
          {fwBanner}
          {filtered.length === 0 ? (
            <Card>{noMatchEmpty}</Card>
          ) : (
            <>
              {(filter === null || filter !== 'ok') && (
                <section aria-label="ต้องดูก่อน">
                  <SectionHeader
                    title="ต้องดูก่อน"
                    note={attentionPonds.length > 0 ? `${attentionPonds.length} บ่อ · เรียงจากอันตรายที่สุด` : undefined}
                    action={{ label: 'เพิ่มบ่อ', icon: 'add', onClick: () => navigate('/shop/add') }}
                  />
                  {attentionPonds.length > 0 ? (
                    <List>{attentionPonds.map(renderPhoneRow)}</List>
                  ) : pendingPonds.length > 0 ? (
                    <Note level="info">{`กำลังอ่านสถานะอีก ${pendingPonds.length} บ่อ`}</Note>
                  ) : (
                    <Note level="info">ทุกบ่อปกติ ไม่มีบ่อที่ต้องดู</Note>
                  )}
                </section>
              )}
              {filter === null && pendingPonds.length > 0 && (
                <section aria-label="กำลังอ่านสถานะ">
                  <SectionHeader title="กำลังอ่านสถานะ" note={`${pendingPonds.length} บ่อ`} />
                  <List>{pendingPonds.map(renderPhoneRow)}</List>
                </section>
              )}
              {(filter === null || filter === 'ok') && normalPonds.length > 0 && (
                <section aria-label="ปกติ">
                  <SectionHeader
                    title="ปกติ"
                    note={`${normalPonds.length} บ่อ`}
                    action={
                      filter === 'ok'
                        ? { label: 'เพิ่มบ่อ', icon: 'add', onClick: () => navigate('/shop/add') }
                        : undefined
                    }
                  />
                  <List>{visibleNormal.map(renderPhoneRow)}</List>
                  {!showAll && normalPonds.length > COLLAPSE_NORMAL_LIMIT && (
                    <Button variant="secondary" onClick={() => setShowAll(true)}>
                      ดูทุกบ่อ
                    </Button>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="shop-stack">
          {filterBar}
          {fwBanner}
          <div className="shop-split">
            <DataTable
              title={filter ? FILTERS.find((f) => f.level === filter)?.label : 'ทุกบ่อ'}
              count={`${filtered.length} บ่อ`}
              tools={
                filter ? (
                  <Button variant="link" size="sm" onClick={() => setFilter(null)}>
                    ดูทุกบ่อ
                  </Button>
                ) : undefined
              }
              columns={columns}
              rows={filtered}
              rowKey={(p) => p.id}
              onRowClick={(p) => navigate(`/shop/pond/${p.id}`)}
              groups={[
                ...(attentionPonds.length > 0
                  ? [{ title: 'ต้องดูก่อน', note: 'เรียงจากอันตรายที่สุด', keys: attentionPonds.map((p) => p.id) }]
                  : []),
                ...(pendingPonds.length > 0
                  ? [{ title: 'กำลังอ่านสถานะ', note: 'รอข้อมูลจากบอร์ด', keys: pendingPonds.map((p) => p.id) }]
                  : []),
                ...(normalPonds.length > 0
                  ? [{ title: 'ปกติ', note: 'ทุกค่าอยู่ในช่วง', keys: normalPonds.map((p) => p.id) }]
                  : []),
              ]}
              empty={noMatchEmpty}
            />
            <div className="shop-side-col">
              <AttentionPanel
                unacked={unackedAlerts}
                ackingId={ackingId}
                now={now}
                online={online}
                onAck={handleShopAck}
              />
              <RecentEventsPanel alerts={alerts} />
            </div>
          </div>
        </div>
      )}
      {popover}
    </PageFrame>
  )
}
