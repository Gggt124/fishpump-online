// Board ข8: the water pump in detail, the wash timer, today's totals and recent changes.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { explainError } from '@/domain/errors'
import { clockText, countdownText, durationText } from '@/domain/format'
import { energyUsedWh, onSeconds, startOfToday, transitions } from '@/domain/today'
import { bool, num, phaseOf, remainingSec } from '@/domain/values'
import { useCommand } from '@/pond/commands'
import { usePond } from '@/pond/usePond'
import { useTb } from '@/tb/context'
import { PondLoading } from '@/screens/legacy/pond/PondLoading'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/legacy/SecH'
import { Tag, type TagLevel } from '@/ui/legacy/Tag'
import { usePumpActions } from '@/screens/legacy/pond/pumpActions'
import { qk } from '@/app/queryKeys'

const RING = 2 * Math.PI * 48
const BEFORE_MIDNIGHT_MS = 6 * 3_600_000

type Cfg = Record<string, unknown>

function setTimes(cfg: Cfg | undefined, set: number): { on: number; off: number } | null {
  if (!cfg) return null
  const on = Number(cfg[`water_set${set}_on`] ?? cfg[`timer${set}_on_sec`])
  const off = Number(cfg[`water_set${set}_off`] ?? cfg[`timer${set}_off_sec`])
  return Number.isFinite(on) && Number.isFinite(off) && on > 0 && off > 0 ? { on, off } : null
}

export function DetailBar({ title, deviceId }: { title: string; deviceId: string }) {
  return (
    <header className="appbar">
      <Link className="back" to={`/pond/${deviceId}`} aria-label="กลับไปหน้าบ่อ" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
      <h1>{title}</h1>
    </header>
  )
}

export function OfflineNote() {
  return (
    <div className="note">
      <span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span>
      <span>ติดต่อบ่อไม่ได้ สั่งงานไม่ได้ตอนนี้</span>
    </div>
  )
}

export function PumpScreen() {
  const { deviceId = '' } = useParams()
  const tb = useTb()
  const live = usePond(deviceId)
  const actions = usePumpActions(deviceId, live)
  const wash = useCommand(deviceId)
  const [washMsg, setWashMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const t = live.snapshot.telemetry
  const v = live.view
  const midnight = startOfToday(live.now)

  const hist = useQuery({
    queryKey: qk.today(deviceId, 'pump', midnight),
    queryFn: () => tb.history(deviceId, ['relay1_on', 'pump_energy_wh'], midnight - BEFORE_MIDNIGHT_MS, Date.now()),
    refetchInterval: 60_000,
  })
  const trips = useQuery({
    queryKey: qk.today(deviceId, 'dry', midnight),
    queryFn: () => tb.alarmCountSince(deviceId, 'rule_65001', midnight),
    refetchInterval: 60_000,
  })

  const tile = v.pump
  const tag: { level: TagLevel; icon?: 'clock' | 'lock' } =
    tile.level === 'ok' ? { level: 'ok' } : tile.level === 'bad' ? { level: 'bad', icon: 'lock' } : tile.level === 'off' ? { level: 'off' } : { level: 'off', icon: 'clock' }
  const phase = phaseOf(t.pump_phase)
  const left = remainingSec(t.pump_countdown_sec, live.now)
  const cycle = num(t.pump_cycle_sec)
  const showRing = v.online && (phase === 'on' || phase === 'off') && left !== null && left > 0
  const frac = showRing && cycle ? Math.min(1, Math.max(0, left! / cycle)) : 0

  const cfg = live.snapshot.client.cfg_pump?.value as Cfg | undefined
  const set = num(t.pump_active_set)
  const times = set === 1 || set === 2 ? setTimes(cfg, set) : null
  const float = bool(t.float_high)

  const relay = (hist.data?.relay1_on ?? [])
  const energy = (hist.data?.pump_energy_wh ?? []).filter((p) => p.ts >= midnight)
  const wh = energyUsedWh(energy)
  const events = transitions(relay).filter((e) => e.ts >= midnight).reverse().slice(0, 5)
  const powerW = num(t.pump_power_w)

  const washNow = async () => {
    setWashMsg(null)
    const r = await wash.send('pump.control', { system: 'wash', action: 'start' })
    if (!r) return
    setWashMsg(r.ok ? { ok: true, text: 'สั่งล้างกรองแล้ว บอร์ดเริ่มล้าง 1 รอบ' } : { ok: false, text: explainError(r.error).text })
  }

  return (
    <>
      <DetailBar title="ปั๊มน้ำ" deviceId={deviceId} />
      <main className="body">
        {live.loading ? <PondLoading live={live} /> : (<>
        <section className="card" style={{ gap: 16 }}>
          <div className="pring">
            {showRing && (
              <svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">
                <circle cx="56" cy="56" r="48" style={{ fill: 'none', stroke: 'var(--surface2)', strokeWidth: 10 }} />
                <circle cx="56" cy="56" r="48" transform="rotate(-90 56 56)"
                  style={{ fill: 'none', stroke: 'var(--brand)', strokeWidth: 10, strokeLinecap: 'round', strokeDasharray: RING.toFixed(1), strokeDashoffset: (RING * (1 - frac)).toFixed(1) }} />
              </svg>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ alignSelf: 'flex-start' }}><Tag level={tag.level} icon={tag.icon}>{tile.state}</Tag></span>
              {showRing ? (
                <>
                  <span className="val" style={{ fontSize: '2.125rem' }}>{countdownText(left!)}</span>
                  <span className="mname">{phase === 'on' ? 'แล้วพักตามรอบ' : 'แล้วเปิดตามรอบ'}</span>
                </>
              ) : (
                tile.sub && <span className="mname"><Phrases text={tile.sub} /></span>
              )}
            </div>
          </div>
          {times && float !== null && (
            <div className="note">
              <span style={{ color: 'var(--brand)' }}><Icon name="clock" size={22} /></span>
              <span>{`รอบตอนนี้: เปิด ${durationText(times.on)} แล้วพัก ${durationText(times.off)} วนไปเรื่อยๆ ใช้ชุดเวลา ${set} เพราะลูกลอย${float ? 'ยกขึ้น' : 'อยู่ล่าง'}`}</span>
            </div>
          )}
          {!v.online ? (
            <OfflineNote />
          ) : tile.action === 'stop' ? (
            <Button variant="secondary" onClick={actions.openStop}>หยุดปั๊มน้ำ</Button>
          ) : tile.action === 'start' ? (
            <Button variant="primary" onClick={() => actions.startJob('start')}>เปิดปั๊มน้ำ</Button>
          ) : v.dryRunLocked ? (
            <Link className="btn red" to={`/pond/${deviceId}`} style={{ textDecoration: 'none' }}>ปั๊มถูกล็อก แก้ที่หน้าบ่อ</Link>
          ) : null}
        </section>

        <section className="sec">
          <SecH title="ล้างกรอง" note="ทำงานแยกจากปั๊มน้ำ" />
          <div className="card">
            <div className="phead">
              <span className="circ c40 bg-s2"><Icon name="filter" size={22} /></span>
              <h3>{v.wash.state === 'กำลังล้าง' ? 'กำลังล้าง' : v.online ? 'พักอยู่' : 'ไม่ทราบ'}</h3>
              <span className="when">{v.wash.sub}</span>
            </div>
            {washMsg && (
              <div className={washMsg.ok ? 'note ok' : 'note bad'} role={washMsg.ok ? 'status' : 'alert'}>
                <Icon name={washMsg.ok ? 'ccheck' : 'alert'} size={22} />
                <span>{washMsg.text}</span>
              </div>
            )}
            <Button variant="ghost" busy={wash.busy} disabled={!v.online || bool(t.wash_running) === true} onClick={washNow}>
              ล้างกรองตอนนี้ 1 รอบ
            </Button>
          </div>
        </section>

        <section className="sec" aria-label="วันนี้">
          <SecH title="วันนี้" note="ตั้งแต่เที่ยงคืน" />
          <div className="card" style={{ gap: 0 }}>
            <div className="kv"><span>เปิดรวม</span><b>{relay.length ? durationText(onSeconds(relay, midnight, live.now)) : '–'}</b></div>
            <div className="kv"><span>ไฟที่ใช้</span><b>{wh === null ? '–' : `${(wh / 1000).toFixed(1)} kWh`}</b></div>
            <div className="kv"><span>กำลังไฟตอนนี้</span><b>{powerW === null ? '–' : `${Math.round(powerW)} W`}</b></div>
            <div className="kv"><span>กันปั๊มเดินแห้งตัดปั๊ม</span><b>{trips.data === undefined ? '–' : `${trips.data} ครั้ง`}</b></div>
          </div>
        </section>

        <section className="sec" aria-label="เหตุการณ์ล่าสุด">
          <SecH title="เหตุการณ์ล่าสุด" note="วันนี้" />
          {events.length === 0 ? (
            <p className="when">วันนี้ยังไม่มีการเปิดหรือหยุด</p>
          ) : (
            <ul className="list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {events.map((e) => (
                <li key={e.ts} className="row">
                  <span className="ri"><Icon name={e.on ? 'fan' : 'clock'} size={22} /></span>
                  <span className="rt"><b>{e.on ? 'เปิด' : 'หยุด'}</b></span>
                  <span className="rv">{clockText(e.ts)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Link className="row list" to={`/settings/${deviceId}/pump`} style={{ color: 'inherit', textDecoration: 'none' }}>
          <span className="ri"><Icon name="gear" size={22} /></span>
          <span className="rt"><b>ตั้งเวลาปั๊มน้ำ</b><small>เวลาเปิด เวลาพัก และล้างกรอง</small></span>
          <span style={{ color: 'var(--ink3)' }}><Icon name="chevr" /></span>
        </Link>
        </>)}
      </main>
      <BottomNav current="pond" />
      {actions.elements}
    </>
  )
}
