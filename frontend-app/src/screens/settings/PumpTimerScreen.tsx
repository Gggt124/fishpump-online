// Board ง2: the two timer sets of the water pump, the wash timer and auto start. Saved to the board with one pump.config.set.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { durationText } from '@/domain/settingsText'
import { pumpCfgOutOfRange, pumpConfigRequest, pumpFormFrom, samePumpForm, stepDuration, type PumpForm, type StartPhase } from '@/domain/pumpForm'
import { num } from '@/domain/values'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { useBoardSave } from '@/settings/useBoardSave'
import { PondLoading } from '@/screens/pond/PondLoading'
import { LoadError, Splash } from '@/theme'
import { BottomNav } from '@/ui/BottomNav'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { Stepper } from '@/ui/Stepper'
import { Switch } from '@/ui/Switch'
import { Toast } from '@/ui/Toast'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const OUT_OF_RANGE = 'ค่าในบอร์ดอยู่นอกช่วงที่แอปแก้ได้ โทรหาช่าง'
const START_OPTIONS: Array<{ value: StartPhase; text: string }> = [
  { value: 'on', text: 'เปิดปั๊ม' },
  { value: 'off', text: 'พักก่อน' },
]

type Cfg = Record<string, unknown>
type DurationKey = 'set1On' | 'set1Off' | 'set2On' | 'set2Off' | 'washOn' | 'washOff'

function Duration({ label, field, text, value, onStep }: {
  label: string
  /** the short name above the stepper */
  field: string
  text: string
  value: number
  onStep: (dir: -1 | 1) => void
}) {
  return (
    <div className="fld">
      <span className="lb">{field}</span>
      <Stepper label={label} value={value} text={text} onStep={onStep} min={value <= 5} max={value >= 86400} />
    </div>
  )
}

function Body({ deviceId }: { deviceId: string }) {
  const live = usePond(deviceId)
  const { save, busy, error } = useBoardSave(deviceId)
  const [edits, setEdits] = useState<Partial<PumpForm>>({})
  // the board's own answer to the last save, until the cfg_pump attribute it was saved over is replaced
  const [saved, setSaved] = useState<{ cfgTs: number | undefined; form: PumpForm } | null>(null)
  const [toast, setToast] = useState(false)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(false), 10_000)
    return () => clearTimeout(t)
  }, [toast])

  if (live.loading) return <PondLoading live={live} />

  const attr = live.snapshot.client.cfg_pump
  const cfg = attr?.value && typeof attr.value === 'object' ? (attr.value as Cfg) : null
  const boardForm = pumpFormFrom(cfg)
  const base = saved && saved.cfgTs === attr?.ts ? saved.form : boardForm
  const form = base ? { ...base, ...edits } : null
  const dirty = !!base && !!form && !samePumpForm(base, form)
  const online = live.view.online
  const activeSet = num(live.snapshot.telemetry.pump_active_set)

  const set = <K extends keyof PumpForm>(key: K, value: PumpForm[K]) => {
    if (!busy) setEdits((e) => ({ ...e, [key]: value }))
  }
  const step = (key: DurationKey, dir: -1 | 1) => {
    const now = form?.[key]
    if (typeof now === 'number') set(key, stepDuration(now, dir))
  }

  const press = async () => {
    if (!cfg || !form) return
    const r = await save('pump.config.set', pumpConfigRequest(cfg, form))
    if (!r.ok) return
    setSaved({ cfgTs: attr?.ts, form: pumpFormFrom(r.reply) ?? form })
    setEdits({})
    setToast(true)
  }

  const timerSet = (n: 1 | 2, f: PumpForm) => {
    const on = f[`set${n}On`]
    const off = f[`set${n}Off`]
    const start = f[`set${n}Start`]
    return (
      <section className="card" style={{ gap: 16 }}>
        <div className="phead">
          <span className="circ c40 bg-s2"><Icon name="clock" size={22} /></span>
          <div style={{ flex: 1 }}>
            <h2>{`ชุดเวลา ${n}`}</h2>
            <span className="when"><Phrases sep=" · " text={`${n === 1 ? 'ใช้ตอนลูกลอยอยู่ล่าง' : 'ใช้ตอนลูกลอยยกขึ้น'}${activeSet === n ? ' · ใช้อยู่ตอนนี้' : ''}`} /></span>
          </div>
        </div>
        <div className="g2">
          <Duration label={`ชุดเวลา ${n} เปิด`} field="เปิด" value={on} text={durationText(on)} onStep={(d) => step(`set${n}On`, d)} />
          <Duration label={`ชุดเวลา ${n} พัก`} field="พัก" value={off} text={durationText(off)} onStep={(d) => step(`set${n}Off`, d)} />
        </div>
        <div className="fld">
          <span className="lb">เริ่มรอบด้วย</span>
          <Segmented label={`ชุดเวลา ${n} เริ่มรอบด้วย`} value={start} options={START_OPTIONS} onChange={(v) => set(`set${n}Start`, v)} />
        </div>
      </section>
    )
  }

  return (
    <>
      <main className="body" style={{ gap: 20 }}>
        <p style={{ color: 'var(--ink2)' }}><Phrases text="ปั๊มเปิดแล้วพักสลับกันไปเรื่อยๆ บอร์ดเลือกชุดเวลาเองตามระดับน้ำที่ลูกลอยวัดได้" /></p>
        {!form ? (
          <div className="note"><span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span><span><Phrases text={cfg && pumpCfgOutOfRange(cfg) ? OUT_OF_RANGE : MISSING} /></span></div>
        ) : (
          <>
            {timerSet(1, form)}
            {timerSet(2, form)}
            {form.washOn !== null && form.washOff !== null && (
              <section className="card" style={{ gap: 16 }}>
                <div className="phead">
                  <span className="circ c40 bg-s2"><Icon name="filter" size={22} /></span>
                  <h2>ล้างกรอง</h2>
                </div>
                <div className="g2">
                  <Duration label="ล้างนาน" field="ล้างนาน" value={form.washOn} text={durationText(form.washOn)} onStep={(d) => step('washOn', d)} />
                  <Duration label="เว้นระหว่างรอบ" field="เว้นระหว่างรอบ" value={form.washOff} text={durationText(form.washOff)} onStep={(d) => step('washOff', d)} />
                </div>
              </section>
            )}
            <div className="list">
              <div className="row">
                <span className="rt">
                  <b><Phrases text="เริ่มทำงานเองเมื่อไฟกลับมา" /></b>
                  <small><Phrases text="ปั๊มน้ำเริ่มรอบใหม่เองหลังไฟกลับมา" /></small>
                </span>
                <Switch label="เริ่มทำงานเองเมื่อไฟกลับมา" checked={form.autoStart} disabled={busy} onChange={(v) => set('autoStart', v)} />
              </div>
            </div>
            <p className="when"><Phrases text="ตั้งได้ตั้งแต่ 5 วินาทีถึง 24 ชั่วโมง ถ้าเปิดสั้นเกินไป น้ำอาจหมุนเวียนไม่พอ" /></p>
          </>
        )}
      </main>
      {toast && <Toast>บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว</Toast>}
      <div className="sticky">
        {error && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span><Phrases text={error} /></span></div>}
        {!online && (
          <div className="note">
            <span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span>
            <span><Phrases text="ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้" /></span>
          </div>
        )}
        <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" disabled={!dirty || !online} onClick={press}>บันทึก</Button>
        <span className="when" style={{ textAlign: 'center' }}><Phrases text="บอร์ดใช้ค่าใหม่ทันทีหลังบันทึก" /></span>
      </div>
    </>
  )
}

export function PumpTimerScreen() {
  const { pond, loading, error, retry } = useCurrentPond()
  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายชื่อบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading) return <Splash />
  return (
    <>
      <header className="appbar">
        <Link className="back" to="/settings" aria-label="กลับไปตั้งค่า" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
        <h1>ตั้งเวลาปั๊มน้ำ</h1>
      </header>
      {pond && <Body key={pond.id} deviceId={pond.id} />}
      <BottomNav current="settings" />
    </>
  )
}
