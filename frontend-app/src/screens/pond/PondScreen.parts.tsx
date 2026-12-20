// The cards of the pond page on the phone (doc 3 6.1, board home tab). One small component per card.
import { useQuery } from '@tanstack/react-query'
import { memo } from 'react'
import { Link } from 'react-router'
import { qk, STALE_TIME } from '@/app/queryKeys'
import { clockText, countdownText } from '@/domain/format'
import { washCycleText, washClock, washView } from '@/domain/wash'
import type { GaugeView, PondView } from '@/domain/pond'
import type { TileView } from '@/domain/tiles'
import { num } from '@/domain/values'
import { usePondLive } from '@/pond/usePondLive'
import { usePower } from '@/pond/usePower'
import type { DeviceSnapshot } from '@/tb/live'
import { useTb } from '@/tb/context'
import { Card } from '@/ui/Card'
import { Gauge } from '@/ui/Gauge'
import { Icon, type IconName, type Tone } from '@/ui/Icon'
import { MiniChart } from '@/ui/MiniChart'
import { Phrases } from '@/ui/Phrases'
import { PowerCard } from '@/ui/PowerCard'
import { PumpButton } from '@/ui/PumpButton'
import { StatusWord, type StatusLevel } from '@/ui/StatusWord'
import type { PumpControlView } from './PondScreen'
import { lastSeen } from './pondText'

const DAY_MS = 24 * 3_600_000
const GAP_MS = 5 * 60_000

const WORD: Record<TileView['level'], StatusLevel> = { ok: 'ok', idle: 'off', warn: 'warn', bad: 'bad', off: 'off' }

const WORD_ICON: Record<TileView['level'], IconName> = { ok: 'ok', idle: 'pause', warn: 'warn', bad: 'lock', off: 'off' }
/** a state that is not on or in trouble has no colour: a line icon (doc 1 section 9) */
const WORD_TONE: Record<TileView['level'], Tone | undefined> = { ok: 'guard', idle: undefined, warn: 'warn', bad: 'bad', off: undefined }

function GaugeCard({ title, icon, tone, view: gaugeView, online, to, aside, onOpen }: {
  title: string
  icon: IconName
  tone: Tone
  view: GaugeView
  online: boolean
  to: string
  aside?: string
  onOpen: (to: string) => void
}) {
  // a board that does not answer vouches for nothing: its last value reads as old, the way the desk's Kpi does
  const view = online ? gaugeView : { ...gaugeView, stale: true }
  const fault = view.value === null && view.fault
  const old = view.value === null || view.stale
  const alarm = view.level === 'warn' && !view.stale
  return (
    <Card title={title} icon={icon} tone={old ? 'off' : tone} alarm={alarm} aside={aside} onOpen={() => onOpen(to)}>
      {fault ? (
        // a broken sensor: a dash and the word, where the dial would be (doc 3 6.1 "เซนเซอร์เสีย")
        <div className="gauge off">
          <div className="pdash num" aria-hidden="true">—</div>
          <div className="gr only">
            <StatusWord level="off">เซนเซอร์ไม่ส่งค่า</StatusWord>
          </div>
        </div>
      ) : (
        <Gauge name={title} view={view} />
      )}
    </Card>
  )
}

export function TempCard({ view, onOpen }: { view: PondView; onOpen: (to: string) => void }) {
  return <GaugeCard title="อุณหภูมิน้ำ" icon="temp" tone="temp" view={view.temp} online={view.online} to="water/temp" aside={lastSeen(view)} onOpen={onOpen} />
}

export function PhCard({ view, onOpen }: { view: PondView; onOpen: (to: string) => void }) {
  return <GaugeCard title="ค่า pH" icon="ph" tone="ph" view={view.ph} online={view.online} to="water/ph" aside={lastSeen(view)} onOpen={onOpen} />
}

/** The pump: its state, the cycle, the round power button, and the dry-run guard under them (the guard opens the same page). */
export function PumpCard({ view, pump, onOpen }: {
  view: PondView
  pump: PumpControlView
  onOpen: () => void
}) {
  const t = view.pump
  const g = view.guard
  const lit = t.level === 'ok' && view.online
  return (
    <Card title="ปั๊มน้ำ" icon="pump" tone={lit ? 'pump' : 'off'} alarm={view.dryRunLocked} aside={lastSeen(view)} onOpen={onOpen}>
      <div className="prun">
        <span className="ptxt">
          <span className={`pword ${WORD[t.level]}`}>
            {!view.dryRunLocked && (
              <Icon name={WORD_ICON[t.level]} size={22} style={WORD_TONE[t.level] ? 'duo' : 'line'} tone={WORD_TONE[t.level]} />
            )}
            {view.dryRunLocked ? 'ปั๊มถูกล็อก' : t.state}
          </span>
          <span className="pcap"><Phrases text={t.sub} /></span>
        </span>
        <PumpButton state={pump.state} label={pump.label} disabled={pump.disabled} onClick={pump.onTap} />
      </div>
      {pump.why && <p className="pwhy"><Phrases text={pump.why} /></p>}
      <div className="pguard">
        <Icon name="guard" size={20} style={view.online ? 'duo' : 'line'} tone={view.online ? 'guard' : undefined} />
        <span className="pgn">กันเดินแห้ง</span>
        <StatusWord level={WORD[g.level]}>{g.state}</StatusWord>
        <span className="pgs"><Phrases text={g.sub} /></span>
      </div>
    </Card>
  )
}

const CRING = 213.6 // the circumference of the ring (r 34)

/** The chiller's strength as a ring with the percent in it (the pond card and the computer's device row). */
export function ChillerRing({ pct, on, small }: { pct: number; on: boolean; small?: boolean }) {
  return (
    <span className={small ? 'pcring sm' : 'pcring'} role="img" aria-label={`แรงทำความเย็น ${pct}%`}>
      <svg viewBox="0 0 80 80" aria-hidden="true" focusable="false">
        <circle className="pcr-t" cx="40" cy="40" r="34" />
        <circle className={on ? 'pcr-f' : 'pcr-f off'} cx="40" cy="40" r="34" style={{ strokeDasharray: CRING, strokeDashoffset: (CRING * (1 - pct / 100)).toFixed(1) }} />
      </svg>
      <span className="num" aria-hidden="true">{pct}%</span>
    </span>
  )
}

export function CoolCard({ view, snapshot, onOpen }: { view: PondView; snapshot: DeviceSnapshot; onOpen: () => void }) {
  const t = view.cool
  const duty = num(snapshot.telemetry.cooling_duty_pct)
  const on = view.online && t.level === 'ok'
  const known = duty !== null && view.online
  const pct = known ? Math.round(Math.min(100, Math.max(0, duty))) : 0
  return (
    <Card title="ชิลเลอร์" icon="cool" tone={on ? 'cool' : 'off'} aside={lastSeen(view)} onOpen={onOpen}>
      <div className="pcenter">
        {known ? (
          <ChillerRing pct={pct} on={on} />
        ) : (
          <span className="pbigv num">—</span>
        )}
        <StatusWord level={WORD[t.level]}>{t.state}</StatusWord>
        <span className="pcap"><Phrases text={t.sub} /></span>
      </div>
    </Card>
  )
}

export function WashCard({ view, onOpen }: { view: PondView; onOpen: () => void }) {
  const t = view.wash
  const live = usePondLive()
  const w = washView(live.snapshot.telemetry, live.snapshot.client.cfg_pump?.value, live.now)
  // a countdown only when the board answers and the report is fresh: an old one would read as now
  const counting = view.online && !view.stale && (w.state === 'washing' || w.state === 'waiting') && w.leftSec !== null
  const total = w.state === 'washing' ? w.onSec : w.offSec
  const clock = counting ? washClock(w.leftSec as number) : null
  // the bar fills with the time gone, against the length of this phase when it is known
  const frac = counting && total ? Math.min(1, Math.max(0, 1 - (w.leftSec as number) / total)) : null
  return (
    <Card title="ล้างกรอง" icon="wash" tone={view.online && t.level === 'ok' ? 'wash' : 'off'} aside={lastSeen(view)} onOpen={onOpen}>
      {clock ? (
        <div className="pwash">
          <span className="pcap">{w.state === 'washing' ? 'ล้างเสร็จในอีก' : 'ล้างรอบถัดไปในอีก'}</span>
          <span className="pwbig" role="img" aria-label={`${w.state === 'washing' ? 'ล้างเสร็จในอีก' : 'ล้างรอบถัดไปในอีก'} ${countdownText(w.leftSec as number)}`}>
            <span className="pbigv num" aria-hidden="true">{clock.value}</span>
            <span className="wunit" aria-hidden="true">{clock.unit}</span>
          </span>
          {frac !== null && (
            <span className="pwbar" aria-hidden="true">
              <i style={{ width: `${(frac * 100).toFixed(0)}%`, background: w.state === 'washing' ? 'var(--tone-wash)' : 'var(--tone-wash-duo)' }} />
            </span>
          )}
          <StatusWord level={WORD[t.level]}>{t.state}</StatusWord>
          {w.onSec !== null && w.offSec !== null && <span className="pcap"><Phrases text={washCycleText(w.onSec, w.offSec)} /></span>}
        </div>
      ) : (
        <>
          <StatusWord level={WORD[t.level]}>{t.state}</StatusWord>
          <span className="pcap"><Phrases text={t.sub} /></span>
        </>
      )}
    </Card>
  )
}

export function PowerCardPond({ view, onOpen }: { view: PondView; onOpen: () => void }) {
  const stale = !view.online || view.stale
  const live = usePondLive()
  const power = usePower(live.pondId, Math.floor(live.now / 60_000) * 60_000)
  return (
    <PowerCard
      pumpW={view.powerW.pump}
      chillerW={view.powerW.chiller}
      stale={stale}
      fault={view.powerFault}
      since={stale && view.lastTs !== null ? clockText(view.lastTs) : undefined}
      todayKwh={power.todayKwh ?? undefined}
      todayPartial={power.todayPartial}
      onOpen={onOpen}
    />
  )
}

/** The 24-hour temperature line with the normal band (the phone card and the computer widget both wrap it). */
export const TempChart = memo(function TempChart({ pondId, view, now }: { pondId: string; view: PondView; now: number }) {
  const tb = useTb()
  const key = view.tempKey
  const winNow = Math.floor(now / 60_000) * 60_000
  const q = useQuery({
    queryKey: qk.history(pondId, key),
    queryFn: () => {
      const end = Date.now()
      return tb.history(pondId, [key], end - DAY_MS, end)
    },
    staleTime: STALE_TIME.history,
    refetchInterval: 5 * 60_000,
  })
  const points = q.data?.[key] ?? []
  const last = view.temp.value
  const [lo, hi] = view.temp.range
  const label = `กราฟอุณหภูมิน้ำ 24 ชั่วโมง${last !== null ? ` ล่าสุด ${last.toFixed(1)} องศา` : ''} ช่วงปกติ ${lo} ถึง ${hi}`
  return <MiniChart points={points} range={view.temp.range} gapMs={GAP_MS} start={winNow - DAY_MS} end={winNow} label={label} unit="°" />
})

/** 24 hours of water temperature with the normal band, and a link to the graph page. */
export const TempChartCard = memo(function TempChartCard({ pondId, view, now }: { pondId: string; view: PondView; now: number }) {
  return (
    <Card
      title="อุณหภูมิน้ำ 24 ชม."
      icon="graph"
      tone={view.online ? 'blue' : 'off'}
      aside={
        <Link className="btn lnk btnsm" to="/graph">
          ดูกราฟ
          <Icon name="right" size={16} />
        </Link>
      }
    >
      <TempChart pondId={pondId} view={view} now={now} />
    </Card>
  )
})
