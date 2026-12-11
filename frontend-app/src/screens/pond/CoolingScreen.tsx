// Board ข9: cooling state, the customer's two modes (spec 6.2), and the curve the technician set (read only).
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { explainError } from '@/domain/errors'
import { energyUsedWh, startOfToday } from '@/domain/today'
import { bool, coolingMode, num, str } from '@/domain/values'
import { useCommand } from '@/pond/commands'
import { usePond } from '@/pond/usePond'
import { useTb } from '@/tb/context'
import { PondLoading } from '@/screens/legacy/pond/PondLoading'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { SecH } from '@/ui/legacy/SecH'
import { DetailBar, OfflineNote } from './PumpScreen'
import { qk } from '@/app/queryKeys'

type Mode = 'auto' | 'force_off'
const MODES: Array<{ id: Mode; label: string }> = [
  { id: 'auto', label: 'อัตโนมัติ' },
  { id: 'force_off', label: 'ปิดไว้' },
]

interface Point { temp_c: number; output_mv: number }

function curveOf(cfg: unknown): Point[] {
  const pts = (cfg as { points?: unknown } | undefined)?.points
  if (!Array.isArray(pts)) return []
  return pts
    .map((p) => ({ temp_c: Number((p as Point).temp_c), output_mv: Number((p as Point).output_mv) }))
    .filter((p) => Number.isFinite(p.temp_c) && Number.isFinite(p.output_mv))
    .sort((a, b) => a.temp_c - b.temp_c)
}

/** start: last temperature before the output rises; full: first temperature at the highest output */
function curveEnds(pts: Point[]): { start: number; full: number } | null {
  if (pts.length < 2) return null
  const max = Math.max(...pts.map((p) => p.output_mv))
  if (max <= 0) return null
  const rise = pts.findIndex((p) => p.output_mv > 0)
  const start = rise > 0 ? pts[rise - 1].temp_c : pts[0].temp_c
  const full = pts.find((p) => p.output_mv === max)!.temp_c
  return { start, full }
}

function CurveChart({ pts, temp, duty }: { pts: Point[]; temp: number | null; duty: number | null }) {
  const W = 326, H = 120
  const max = Math.max(...pts.map((p) => p.output_mv), 1)
  const t0 = pts[0].temp_c - 2
  const t1 = pts[pts.length - 1].temp_c + 2
  const x = (t: number) => Math.min(W, Math.max(0, ((t - t0) / (t1 - t0)) * W))
  const y = (mv: number) => H - (mv / max) * (H - 10)
  const line = [`0,${y(pts[0].output_mv)}`, ...pts.map((p) => `${x(p.temp_c).toFixed(1)},${y(p.output_mv).toFixed(1)}`), `${W},${y(pts[pts.length - 1].output_mv)}`].join(' ')
  const ticks = Array.from({ length: 4 }, (_, i) => t0 + ((t1 - t0) * i) / 3)
  const ends = curveEnds(pts)
  const label = `กราฟแรงทำความเย็น${ends ? ` เริ่มที่ ${ends.start} องศา แรงสุดที่ ${ends.full} องศา` : ''}${temp !== null ? ` ตอนนี้ ${temp.toFixed(1)} องศา` : ''}${duty !== null ? ` แรง ${Math.round(duty)} เปอร์เซ็นต์` : ''}`
  return (
    <svg className="chart" viewBox={`0 -8 ${W} 150`} role="img" aria-label={label}>
      <line x1="0" y1={H} x2={W} y2={H} style={{ stroke: 'var(--line)' }} />
      <polyline points={line} style={{ fill: 'none', stroke: 'var(--brand)', strokeWidth: 3, strokeLinejoin: 'round' }} />
      {temp !== null && (
        <>
          <line x1={x(temp)} y1="0" x2={x(temp)} y2={H} style={{ stroke: 'var(--gold)', strokeWidth: 2, strokeDasharray: '4 5' }} />
          {duty !== null && <circle cx={x(temp)} cy={y((duty / 100) * max)} r="7" style={{ fill: 'var(--gold)', stroke: 'var(--surface)', strokeWidth: 3 }} />}
        </>
      )}
      {ticks.map((t, i) => (
        <text key={i} x={Math.min(W - 26, x(t))} y={H + 18} style={{ fill: 'var(--ink3)', fontSize: '.8125rem' }}>{`${Math.round(t)}°`}</text>
      ))}
    </svg>
  )
}

export function CoolingScreen() {
  const { deviceId = '' } = useParams()
  const tb = useTb()
  const live = usePond(deviceId)
  const cmd = useCommand(deviceId)
  const [override, setOverride] = useState<Mode | null>(null)
  const [error, setError] = useState<string | null>(null)
  const t = live.snapshot.telemetry
  const v = live.view
  const mode = coolingMode(t.cooling_mode_name)
  const testing = mode === 'test'

  // the board's own value wins once it agrees with what was just set
  useEffect(() => {
    if (override && mode === override) setOverride(null)
  }, [mode, override])

  const midnight = startOfToday(live.now)
  const hist = useQuery({
    queryKey: qk.today(deviceId, 'chiller', midnight),
    queryFn: () => tb.history(deviceId, ['chiller_energy_wh'], midnight, Date.now()),
    refetchInterval: 60_000,
  })
  const wh = energyUsedWh(hist.data?.chiller_energy_wh ?? [])

  const checked: Mode | null = testing ? null : override ?? (mode === 'auto' || mode === 'force_off' ? mode : null)
  const choose = async (m: Mode) => {
    if (m === checked || cmd.busy) return
    setError(null)
    const r = await cmd.send('cooling.mode.set', { mode: m })
    if (!r) return
    if (r.ok) setOverride(m)
    else setError(explainError(r.error).text)
  }

  const cfg = live.snapshot.client.cfg_cooling?.value as { min_off_sec?: unknown } | undefined
  const pts = curveOf(cfg)
  const ends = curveEnds(pts)
  const minOff = num({ ts: 0, value: cfg?.min_off_sec })
  const restMin = minOff !== null ? Math.max(1, Math.round(minOff / 60)) : null
  const duty = num(t.cooling_duty_pct)
  const temp = v.temp.value
  const on = bool(t.cooling_on) === true
  const sensor = str(t.cooling_sensor_state)
  // in auto mode the board switches the chiller off while it cannot read the temperature
  const sensorDead = sensor === 'fault' || ['read_failed', 'out_of_range'].includes(str(t.cooling_fault_code) ?? '')
  const stopped = mode === 'auto' && sensorDead
  const title = !v.online ? 'ไม่ทราบ' : testing ? 'ช่างกำลังทดสอบ' : mode === 'force_off' ? 'ปิดความเย็นไว้' : stopped ? 'หยุดอยู่ เซนเซอร์อุณหภูมิเสีย' : on ? 'กำลังทำความเย็น' : 'พัก น้ำเย็นพอแล้ว'
  const when = [duty !== null && !stopped ? `แรง ${Math.round(duty)}%` : null, temp !== null ? `น้ำ ${temp.toFixed(1)}°` : null].filter(Boolean).join(' · ')
  const chillerW = num(t.chiller_power_w)

  return (
    <>
      <DetailBar title="ความเย็น" deviceId={deviceId} />
      <main className="body">
        {live.loading ? <PondLoading live={live} /> : (<>
        <section className="card" style={{ gap: 16 }}>
          <div className="phead">
            <span className="circ c56 pad cool"><Icon name="snow" size={30} /></span>
            <div style={{ flex: 1 }}>
              <h2 style={{ fontSize: '1.375rem', lineHeight: 1.3 }}><Phrases text={title} /></h2>
              {when && <span className="when"><Phrases text={when} sep=" · " /></span>}
            </div>
          </div>
          <div className="fld">
            <span className="lb" id="cool-mode">โหมด</span>
            <div className="seg" role="radiogroup" aria-labelledby="cool-mode">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={checked === m.id}
                  className={checked === m.id ? 'on' : undefined}
                  disabled={!v.online || testing || cmd.busy}
                  onClick={() => choose(m.id)}
                >
                  {checked === m.id && <Icon name="ccheck" size={20} />}
                  {m.label}
                </button>
              ))}
            </div>
            {cmd.busy && <span className="hint" role="status">กำลังส่งไปที่บอร์ด…</span>}
            <span className="hint">อัตโนมัติ: เย็นแรงขึ้นเมื่อน้ำอุ่นขึ้น ปิดไว้: ไม่ทำความเย็นเลย จนกว่าจะเปลี่ยนกลับ</span>
          </div>
          {testing && <div className="note warn"><Icon name="alert" size={22} /><span>ช่างกำลังทดสอบความเย็นอยู่ เปลี่ยนโหมดไม่ได้ตอนนี้</span></div>}
          {error && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span>{error}</span></div>}
          {!v.online && <OfflineNote />}
        </section>

        <section className="sec">
          <SecH title="เย็นแรงแค่ไหน" note="ตั้งโดยช่าง" />
          <div className="card">
            {pts.length >= 2 ? <CurveChart pts={pts} temp={temp} duty={duty} /> : <p className="when">ยังไม่มีข้อมูลกราฟความเย็นจากบอร์ด</p>}
            {ends && (
              <div className="note">
                <span style={{ color: 'var(--brand)' }}><Icon name="info" size={22} /></span>
                <span>{`เริ่มเย็นที่ ${ends.start.toFixed(1)}° และเย็นแรงสุดที่ ${ends.full.toFixed(1)}° ถ้าอยากเปลี่ยน ติดต่อช่างประจำบ่อ`}</span>
              </div>
            )}
          </div>
        </section>

        <section className="sec" aria-label="ตอนนี้">
          <SecH title="ตอนนี้" />
          <div className="card" style={{ gap: 0 }}>
            <div className="kv">
              <span>เซนเซอร์อุณหภูมิ</span>
              <b style={{ color: sensor === 'ok' ? 'var(--ok)' : sensor === 'fault' ? 'var(--bad)' : undefined }}>
                {sensor === 'ok' ? 'ปกติ' : sensor === 'fault' ? 'เสีย' : 'ไม่ทราบ'}
              </b>
            </div>
            <div className="kv"><span>กำลังไฟ Chiller</span><b>{chillerW === null ? '–' : `${Math.round(chillerW)} W`}</b></div>
            <div className="kv"><span>ไฟที่ใช้วันนี้</span><b>{wh === null ? '–' : `${(wh / 1000).toFixed(1)} kWh`}</b></div>
            <div className="kv"><span>พักเครื่องหลังปิด</span><b>{restMin === null ? '–' : `อย่างน้อย ${restMin} นาที`}</b></div>
          </div>
          {restMin !== null && (
            <p className="when">{`ระบบพักคอมเพรสเซอร์อย่างน้อย ${restMin} นาทีหลังปิดทุกครั้ง เพื่อไม่ให้เครื่องเสีย บางครั้งจึงเริ่มเย็นช้ากว่าที่คาด`}</p>
          )}
        </section>
        </>)}
      </main>
      <BottomNav current="pond" />
    </>
  )
}
