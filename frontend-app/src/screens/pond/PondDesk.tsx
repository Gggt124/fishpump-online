// The pond overview on narrow and desk (doc 3 6.1 "คอม"): a bento of widgets under the hero. PondScreen passes what it
// already worked out; this file only lays it out. Every widget opens its page in the Drawer (DetailHost in PondRoute).
import { memo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { usePondAlerts } from '@/alerts/useAlerts'
import { archived } from '@/app/features'
import { clockText, countdownText, durationText } from '@/domain/format'
import { RANGES, type RangeId } from '@/domain/history'
import type { GaugeView, PondView } from '@/domain/pond'
import { findRangeRule, rangeOfRule, rulesFrom, type Range } from '@/domain/rules'
import { pumpFormFrom } from '@/domain/pumpForm'
import { powerTotal } from '@/domain/power'
import { num } from '@/domain/values'
import { spanSeconds } from '@/domain/runs'
import { washClock, washCycleText, washView } from '@/domain/wash'
import { useGraphData, type GraphKind } from '@/pond/useGraphData'
import { usePower } from '@/pond/usePower'
import { useRuns } from '@/pond/useRuns'
import {
  finiteSeries,
  GRAPH_META,
  METRIC_OPTIONS,
  RANGE_OPTIONS,
  toRunsLanes,
} from '@/screens/graph/graphHelpers'
import { useDisplay } from '@/settings/useDisplay'
import type { DeviceSnapshot } from '@/tb/live'
import { Button } from '@/ui/Button'
import { DataTable, type DataTableColumn } from '@/ui/DataTable'
import { Empty, Skeleton } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { KeyValueRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { PumpButton } from '@/ui/PumpButton'
import { Segmented } from '@/ui/Segmented'
import { StatusWord, type StatusLevel } from '@/ui/StatusWord'
import { frac } from '@/ui/Gauge'
import { LineChart } from '@/ui/LineChart'
import { DeviceRow, Kpi, Widget } from '@/ui/Widget'
import type { PumpControlView } from './PondScreen'
import { ChillerRing } from './PondScreen.parts'
import { lastSeen } from './pondText'

const RECENT = 5
const TILE: Record<PondView['pump']['level'], StatusLevel> = { ok: 'ok', idle: 'off', warn: 'warn', bad: 'bad', off: 'off' }

const range = (r: Range, ph = false) => `${ph ? r[0].toFixed(1) : r[0]}–${ph ? r[1].toFixed(1) : r[1]}`

/** The Kpi of a gauge: out of range the number turns bad; an old, missing or broken value is `off` and says so. */
function gaugeKpi(g: GaugeView, online: boolean) {
  const unit = g.unit === '°C' ? '°C' : undefined
  if (g.value === null) return { value: '–', unit, level: 'off' as const, status: g.fault ? 'เซนเซอร์ไม่ส่งค่า' : 'ยังไม่มีค่า' }
  const value = g.value.toFixed(1)
  if (!online || g.stale) return { value, unit, level: 'off' as const, status: 'ค่าเก่า', statusIcon: 'clock' as const }
  // the same words as the phone's dial; the range goes on its own line under the word
  const caption = `ช่วงปกติ ${range(g.range, g.unit === 'pH')}${g.unit === '°C' ? '°' : ''}`
  if (g.level === 'warn') return { value, unit, level: 'bad' as const, status: g.value > g.range[1] ? 'สูงเกิน' : 'ต่ำเกิน', caption }
  return { value, unit, level: 'ok' as const, status: 'ปกติ', caption }
}

function GaugeWidget({ title, icon, tone, g, view, onOpen }: {
  title: string
  icon: 'temp' | 'ph'
  tone: 'temp' | 'ph'
  g: GaugeView
  view: PondView
  onOpen: () => void
}) {
  const k = gaugeKpi(g, view.online)
  const deg = g.unit === '°C' ? '°' : ''
  return (
    <Widget title={title} icon={icon} tone={k.level === 'off' ? 'off' : k.level === 'bad' ? 'bad' : tone} span={3} note={lastSeen(view)} alarm={k.level === 'bad'} onOpen={onOpen}>
      <Kpi {...k} dial={{ frac: g.value === null ? null : frac(g.value, g.scale), tone, min: `${g.scale[0]}${deg}`, max: `${g.scale[1]}${deg}` }} />
    </Widget>
  )
}

function PumpWidget({ view, pump, onOpen, onSchedule }: {
  view: PondView
  pump: PumpControlView
  onOpen: () => void
  onSchedule?: () => void
}) {
  const t = view.pump
  const g = view.guard
  const lit = view.online && t.level === 'ok'
  return (
    <Widget title="ปั๊มน้ำ" icon="pump" tone={lit ? 'pump' : 'off'} span={3} alarm={view.dryRunLocked} note={lastSeen(view)} link={onSchedule ? { label: 'ตั้งเวลา', onClick: onSchedule } : undefined} onOpen={onOpen}>
      <div className="prun">
        <span className="ptxt">
          <span className={`pword ${TILE[t.level]}`}>{view.dryRunLocked ? 'ล็อกอยู่' : t.state}</span>
          <span className="pcap"><Phrases text={t.sub} /></span>
        </span>
        <PumpButton state={pump.state} label={pump.label} disabled={pump.disabled} onClick={pump.onTap} />
      </div>
      {pump.why && pump.state !== 'locked' && <p className="pwhy"><Phrases text={pump.why} /></p>}
      <div className="pguard-dk">
        <Icon name={g.level === 'bad' ? 'bad' : 'guard'} size={16} style={view.online ? 'duo' : 'line'} tone={view.online ? (g.level === 'bad' ? 'bad' : 'guard') : undefined} />
        <span>กันเดินแห้ง</span>
        <b className={TILE[g.level]}>{g.state}</b>
      </div>
    </Widget>
  )
}

function PowerWidget({ pondId, now, view, onOpen }: { pondId: string; now: number; view: PondView; onOpen: () => void }) {
  const { pump, chiller } = view.powerW
  const stale = !view.online || view.stale
  const { totalW: total, partial } = powerTotal(pump, chiller)
  const fault = view.powerFault.pump || view.powerFault.chiller
  const power = usePower(pondId, now)
  const w = (v: number | null) => (v === null ? '–' : `${Math.round(v)} W`)
  const title = stale ? 'ไฟฟ้าล่าสุด' : 'ไฟฟ้าตอนนี้'
  // both meters answering and fresh: the total, today's energy, and the split in bars (the board's power widget)
  if (total !== null && !stale && !partial) {
    const scale = Math.max(1200, pump ?? 0, chiller ?? 0)
    const bar = (name: string, v: number | null, tone: string) => (
      <span className="kbrow">
        <span className="kbl"><span>{name}</span><span className="num">{w(v)}</span></span>
        <span className="pwbar" aria-hidden="true"><i style={{ width: `${Math.min(100, ((v ?? 0) / scale) * 100).toFixed(0)}%`, background: `var(--tone-${tone})` }} /></span>
      </span>
    )
    return (
      <Widget title={title} icon="power" tone="power" span={3} onOpen={onOpen}>
        <div className="kpi kd ok">
          <div className="kl">
            <span className="kn"><span className="num">{total}</span><span className="u">W</span></span>
            {power.todayKwh !== null && <span className="pcap kday num">วันนี้ {power.todayKwh.toFixed(1)} kWh</span>}
          </div>
          <div className="kbars">
            {bar('ปั๊มน้ำ', pump, 'pump')}
            {bar('ชิลเลอร์', chiller, 'cool')}
          </div>
        </div>
      </Widget>
    )
  }
  const status = total === null
    ? fault ? 'มิเตอร์ไม่ตอบ' : 'ยังไม่มีค่า'
    : stale
      ? `ค่าเมื่อ ${view.lastTs === null ? '–' : clockText(view.lastTs)}${partial ? ' · เฉพาะที่วัดได้' : ''}`
      : 'รวมเฉพาะที่วัดได้'
  // a meter that does not answer is a warning (warn), none at all or an old value is only unknown (off)
  const level: StatusLevel = total === null || stale ? 'off' : partial && fault ? 'warn' : 'ok'
  return (
    <Widget title={title} icon="power" tone={stale ? 'off' : 'power'} span={3} onOpen={onOpen}>
      <Kpi value={total === null ? '–' : String(total)} unit={total === null ? undefined : 'W'} level={level} status={status} />
    </Widget>
  )
}

function OtherDevices({ view, snapshot, now, open }: { view: PondView; snapshot: DeviceSnapshot; now: number; open: (page: string) => void }) {
  const duty = num(snapshot.telemetry.cooling_duty_pct)
  const on = view.online
  const w = washView(snapshot.telemetry, snapshot.client.cfg_pump?.value, now)
  const counting = on && !view.stale && (w.state === 'washing' || w.state === 'waiting') && w.leftSec !== null
  const clock = counting ? washClock(w.leftSec as number) : null
  const cyc = w.onSec !== null && w.offSec !== null ? ` · ${washCycleText(w.onSec, w.offSec)}` : ''
  const lead = w.state === 'washing' ? 'ล้างเสร็จในอีก' : 'ล้างรอบถัดไปในอีก'
  return (
    <Widget title="อุปกรณ์อื่น" span={4} note="· บอร์ดคุมเอง">
      <DeviceRow
        icon="cool" tone="cool" on={on && view.cool.level === 'ok'} title="ชิลเลอร์"
        detail={`${view.cool.state} · ${view.cool.sub}`}
        control={duty !== null && on ? <ChillerRing pct={Math.round(Math.min(100, Math.max(0, duty)))} on={view.cool.level === 'ok'} small /> : undefined}
        onOpen={() => open('cooling')}
      />
      <DeviceRow
        icon="wash" tone="wash" on={on && view.wash.level === 'ok'} title="ล้างกรอง" detail={`${view.wash.state}${cyc}`}
        control={clock ? (
          <span className="dvv" role="img" aria-label={`${lead} ${countdownText(w.leftSec as number)}`}>
            <span className="num" aria-hidden="true"><b>{clock.value}</b> {clock.unit}</span>
            <span className="pcap" aria-hidden="true">{lead}</span>
          </span>
        ) : undefined}
        onOpen={() => open('wash')}
      />
    </Widget>
  )
}

/** Overview 8-col chart widget with metric (temp/pH/power) and range (24h/7d/30d) pickers plus link to /graph. */
function ChartWidget({ pondId, view, now, readOnly }: { pondId: string; view: PondView; now: number; readOnly?: boolean }) {
  const [kind, setKind] = useState<GraphKind>('temp')
  const [range, setRange] = useState<RangeId>('24h')
  const { display } = useDisplay()
  const meta = GRAPH_META[kind]
  const band = kind === 'temp' ? view.temp.range : kind === 'ph' ? view.ph.range : undefined
  const data = useGraphData(pondId, kind, range, {
    tempKey: view.tempKey,
    band,
    unitPrice: display.unitPrice,
    now,
  })

  const runs = toRunsLanes(data.runs24, data.dailyRuns, range)
  const pumpPower = finiteSeries(data.powerLines.pump)
  const chillerPower = finiteSeries(data.powerLines.chiller)
  const hasPowerLines = pumpPower.length > 0 || chillerPower.length > 0
  const hasEnergy = !!data.energy && data.energy.totalKwh !== null

  return (
    <section className="wg c8 r2 fcol" role="group" aria-label={meta.title} aria-busy={data.loading ? 'true' : undefined}>
      <div className="ghd">
        <div className="wh ghd-head">
          <span className="wt">{meta.title}</span>
          <span className="mut">· {RANGES[range].label}</span>
          {!readOnly && (
            <Link className="wlk" to={`/graph?k=${kind}&r=${range}`}>
              เปิดแบบเต็ม
              <Icon name="right" size={16} />
            </Link>
          )}
        </div>
        <div className="ghd-pick">
          <Segmented label="เลือกค่าที่ดู" value={kind} options={METRIC_OPTIONS} onChange={setKind} />
          <div className="ghd-sm">
            <Segmented label="ช่วงเวลา" value={range} options={RANGE_OPTIONS} onChange={setRange} />
          </div>
        </div>
      </div>

      {data.loading ? (
        <span className="cload">
          <Skeleton w="50%" h={34} />
          <Skeleton w="35%" h={14} />
        </span>
      ) : data.error ? (
        <Empty icon="cloudx" tone="off" title="โหลดกราฟไม่ได้" action={{ label: 'ลองใหม่', onClick: data.retry }} />
      ) : kind === 'power' ? (
        <div className="gbody">
          {hasEnergy && data.energy && data.energy.totalKwh !== null && (
            <div className="gpwr">
              <span className="gpwr-main">
                <b className="num">{data.energy.totalKwh.toFixed(1)} kWh</b>
                {!archived('powerCost') && data.energy.costBaht !== null && (
                  <span className="gpwr-cost num">ประมาณ {data.energy.costBaht} บาท</span>
                )}
              </span>
              {!archived('powerCost') && <span className="pcap num">หน่วยละ {display.unitPrice.toFixed(2)} บาท</span>}
            </div>
          )}
          {hasPowerLines || !hasEnergy ? (
            <LineChart
              series={pumpPower}
              primaryLabel="ปั๊มน้ำ"
              secondary={{ label: 'ชิลเลอร์', series: chillerPower, gapMs: RANGES[range].gapMs }}
              unit="W"
              label={meta.title}
              gapMs={RANGES[range].gapMs}
              runs={runs}
              table={false}
            />
          ) : (
            <Note level="info">ยังไม่มีประวัติกำลังไฟ (W) ช่วงนี้ · ดูสรุปหน่วยไฟด้านบน</Note>
          )}
        </div>
      ) : (
        <LineChart
          series={finiteSeries(data.points)}
          band={band}
          unit={meta.unit}
          label={meta.title}
          gapMs={RANGES[range].gapMs}
          runs={runs}
          table={false}
        />
      )}
    </section>
  )
}

/** "เครื่องทำงานช่วงนี้ · 24 ชม.": how long each machine ran and when it last changed, from the board's history. */
const RunsWidget = memo(function RunsWidget({ pondId, now }: { pondId: string; now: number }) {
  const { runs, loading } = useRuns(pondId, now)
  const state = (spans: Array<[number, number]>) => {
    const l = spans.at(-1)
    if (!l) return 'ไม่ได้ทำงานในช่วงนี้'
    return l[1] >= now - 60_000 ? 'ทำงานอยู่ตอนนี้' : `หยุดล่าสุด ${clockText(l[1])}`
  }
  return (
    <Widget title="เครื่องทำงานช่วงนี้" icon="timer" tone="blue" span={4} note="· 24 ชม." loading={loading}>
      {runs && (
        <>
          <DeviceRow icon="pump" tone="pump" on title="ปั๊มน้ำ" detail={state(runs.pump)} control={<span className="num dvv">{durationText(spanSeconds(runs.pump))}</span>} />
          <DeviceRow icon="cool" tone="cool" on title="ชิลเลอร์" detail={state(runs.chiller)} control={<span className="num dvv">{durationText(spanSeconds(runs.chiller))}</span>} />
          <DeviceRow
            icon="wash" tone="wash" on title="ล้างกรอง"
            detail={runs.wash.length ? `ล่าสุด ${clockText(runs.wash[runs.wash.length - 1][0])}` : 'ยังไม่ได้ล้างในช่วงนี้'}
            control={<span className="num dvv">{runs.wash.length} ครั้ง</span>}
          />
        </>
      )}
    </Widget>
  )
})

type AlertRow = { key: string; title: string; sub: string; level: StatusLevel; word: string; when: string; to: string }

const LEVEL_WORD = { bad: ['bad', 'อันตราย'], warn: ['warn', 'ต้องดู'], info: ['off', 'แจ้งให้ทราบ'] } as const

/** "บ่อ ก · 29.0° · ตั้งแต่ 10:00 น." under a pond's own table: the pond name is the page's, so it is dropped. */
const without = (sub: string, name: string) => (sub.startsWith(`${name} · `) ? sub.slice(name.length + 3) : sub)

function RecentAlerts({ pondId, name, readOnly }: { pondId: string; name: string; readOnly?: boolean }) {
  const a = usePondAlerts(pondId, name)
  const navigate = useNavigate()
  const alertsBase = readOnly ? '/shop/alerts' : '/alerts'
  const mine: AlertRow[] = [
    ...a.active
      .map((v) => ({
        key: v.id, title: v.title, sub: without(v.sub, name), level: LEVEL_WORD[v.level][0], word: LEVEL_WORD[v.level][1],
        when: clockText(v.since), to: `${alertsBase}/${v.id}`,
      })),
    ...a.history
      .map((h, i) => ({ key: `h${h.at}-${i}`, title: h.title, sub: without(h.sub, name), level: 'ok' as const, word: 'กลับมาปกติ', when: h.when, to: alertsBase })),
  ].slice(0, RECENT)
  const columns: Array<DataTableColumn<AlertRow>> = [
    { key: 't', header: 'เรื่อง', width: 'minmax(0,1fr)', render: (r) => <span className="rtx"><span className="rt">{r.title}</span><span className="rd">{r.sub}</span></span> },
    { key: 'l', header: 'ระดับ', width: '8.5rem', render: (r) => <StatusWord level={r.level}>{r.word}</StatusWord> },
    { key: 'w', header: 'เวลา', width: '6.5rem', hideNarrow: true, render: (r) => <span className="rd num">{r.when}</span> },
  ]
  return (
    <div className="bsp c8">
      <DataTable
        title="แจ้งเตือนล่าสุด · บ่อนี้"
        tools={<Button variant="link" onClick={() => navigate(alertsBase)}>ดูทั้งหมด</Button>}
        columns={columns}
        rows={mine}
        rowKey={(r) => r.key}
        onRowClick={(r) => navigate(r.to)}
        loading={a.loading}
        empty={<Empty icon="ok" tone="guard" title="ยังไม่มีเรื่องแจ้ง" />}
      />
    </div>
  )
}

/** What the pond uses now, read from the board's own attributes; "—" for what it has not sent. */
function SettingsInUse({ snapshot, onMore }: { snapshot: DeviceSnapshot; onMore?: () => void }) {
  const rules = rulesFrom(snapshot.client.alarm_rules?.value) ?? []
  const t = rangeOfRule(findRangeRule(rules, 'temp'))
  const ph = rangeOfRule(findRangeRule(rules, 'ph'))
  const f = pumpFormFrom(snapshot.client.cfg_pump?.value)
  const prot = snapshot.client.cfg_protection?.value as { pump?: { enabled?: unknown; dry_trip_sec?: unknown } } | undefined
  const guard = prot?.pump
  const trip = typeof guard?.dry_trip_sec === 'number' ? guard.dry_trip_sec : null
  return (
    <Widget title="ค่าที่บ่อนี้ใช้อยู่" icon="tune" tone="blue" span={4} link={onMore ? { label: 'ตั้งค่า', onClick: onMore } : undefined}>
      <KeyValueRow label="ช่วงอุณหภูมิ" value={t ? `${range(t)} °C` : '—'} numeric />
      <KeyValueRow label="ช่วง pH" value={ph ? range(ph, true) : '—'} numeric />
      <KeyValueRow label="รอบปั๊ม" value={f ? `เปิด ${durationText(f.set1On)} · พัก ${durationText(f.set1Off)}` : '—'} />
      <KeyValueRow label="ล้างกรอง" value={f?.washOn != null && f.washOff != null ? `ล้าง ${durationText(f.washOn)} · พัก ${durationText(f.washOff)}` : '—'} />
      <KeyValueRow label="กันเดินแห้ง" value={guard?.enabled === false ? 'ปิดอยู่' : trip !== null ? `ตัดที่ ${durationText(trip)}` : guard ? 'เปิดอยู่' : '—'} />
    </Widget>
  )
}

export function PondDesk({ pondId, name, view, snapshot, now, cols, pump, open, readOnly }: {
  pondId: string
  name: string
  view: PondView
  snapshot: DeviceSnapshot
  now: number
  cols: 6 | 12
  pump: PumpControlView
  open: (page: string) => void
  readOnly?: boolean
}) {
  const navigate = useNavigate()
  const clockMin = Math.floor(now / 60_000) * 60_000
  return (
    <div className="bento" data-cols={cols}>
      <GaugeWidget title="อุณหภูมิน้ำ" icon="temp" tone="temp" g={view.temp} view={view} onOpen={() => open('water/temp')} />
      <GaugeWidget title="ค่า pH" icon="ph" tone="ph" g={view.ph} view={view} onOpen={() => open('water/ph')} />
      <PowerWidget pondId={pondId} now={clockMin} view={view} onOpen={() => open('power')} />
      <PumpWidget view={view} pump={pump} onOpen={() => open('pump')} onSchedule={readOnly ? undefined : () => navigate(`/settings/${pondId}/pump`)} />
      <ChartWidget pondId={pondId} view={view} now={clockMin} readOnly={readOnly} />
      <OtherDevices view={view} snapshot={snapshot} now={now} open={open} />
      <RunsWidget pondId={pondId} now={clockMin} />
      <RecentAlerts pondId={pondId} name={name} readOnly={readOnly} />
      <SettingsInUse snapshot={snapshot} onMore={readOnly ? undefined : () => navigate('/settings')} />
    </div>
  )
}
