// Board ง3: the safe temperature and pH ranges and the alert for leaving them, saved as board alarm rules (two alarms.rules.set, temperature first).
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { explainError } from '@/domain/errors'
import {
  DEFAULT_RANGES, rangeChanges, rangeFormFrom, rangeRuleRequests, rulesFrom, stepRange,
  type AlarmRule, type Range, type RangeForm, type RangeKind,
} from '@/domain/rules'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import { useBoardSave } from '@/settings/useBoardSave'
import { PondLoading } from '@/screens/pond/PondLoading'
import { LoadError, Splash } from '@/theme'
import { BottomNav } from '@/ui/BottomNav'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { Phrases } from '@/ui/Phrases'
import { Stepper } from '@/ui/Stepper'
import { Switch } from '@/ui/Switch'
import { Toast } from '@/ui/Toast'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const SCALE: Range = [20, 32]
const sameRange = (a: Range, b: Range) => a[0] === b[0] && a[1] === b[1]

/** The rules as they stand after a board reply: the stored rule replaces the one with its id, or is added. */
function withRule(rules: AlarmRule[], sent: AlarmRule, reply: unknown): AlarmRule[] {
  const stored = reply && typeof reply === 'object' && (reply as { rule?: unknown }).rule
  const rule = stored && typeof stored === 'object' ? (stored as AlarmRule) : sent
  return rule.id !== undefined && rules.some((r) => r.id === rule.id) ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule]
}

function RangePair({ kind, label, range, text, busy, onStep }: {
  kind: RangeKind
  /** what the buttons say they change, e.g. "อุณหภูมิ" */
  label: string
  range: Range
  text: (v: number) => string
  busy: boolean
  onStep: (end: 0 | 1, dir: -1 | 1) => void
}) {
  const ends: Array<{ end: 0 | 1; name: string }> = [{ end: 0, name: 'ต่ำสุด' }, { end: 1, name: 'สูงสุด' }]
  return (
    <div className="g2">
      {ends.map(({ end, name }) => (
        <div className="fld" key={end}>
          <span className="lb">{name}</span>
          <Stepper
            label={`${label}${name}`}
            value={range[end]}
            text={text(range[end])}
            onStep={(d) => !busy && onStep(end, d)}
            min={sameRange(stepRange(range, end, -1, kind), range)}
            max={sameRange(stepRange(range, end, 1, kind), range)}
          />
        </div>
      ))}
    </div>
  )
}

function Body({ deviceId }: { deviceId: string }) {
  const live = usePond(deviceId)
  const { save, busy, error } = useBoardSave(deviceId)
  const [edits, setEdits] = useState<Partial<RangeForm>>({})
  // the rules as the board answered the saves, until the alarm_rules attribute they were saved over is replaced
  const [stored, setStored] = useState<{ ts: number | undefined; rules: AlarmRule[] } | null>(null)
  const [partial, setPartial] = useState<string | null>(null)
  const [toast, setToast] = useState(false)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(false), 10_000)
    return () => clearTimeout(t)
  }, [toast])

  if (live.loading) return <PondLoading live={live} />

  const attr = live.snapshot.client.alarm_rules
  const attrRules = rulesFrom(attr?.value)
  const rules = stored && stored.ts === attr?.ts ? stored.rules : attrRules
  const base = rules ? rangeFormFrom(rules) : null
  const form = base ? { ...base, ...edits } : null
  const changed = rules && form ? rangeChanges(rules, form, rangeFormFrom(attrRules ?? rules).alert) : { temp: false, ph: false }
  const dirty = changed.temp || changed.ph
  const online = live.view.online

  const edit = (e: Partial<RangeForm>) => {
    if (!busy) setEdits((x) => ({ ...x, ...e }))
  }

  const press = async () => {
    if (!rules || !form) return
    setPartial(null)
    let now = rules
    const sent = rangeRuleRequests(rules, form, changed)
    for (const [i, rule] of sent.entries()) {
      const r = await save('alarms.rules.set', rule)
      if (!r.ok) {
        if (i > 0) setPartial(`บันทึกอุณหภูมิแล้ว แต่ยังไม่ได้บันทึก pH ${explainError(r.error).text}`)
        return
      }
      now = withRule(now, rule, r.reply)
      setStored({ ts: attr?.ts, rules: now })
    }
    setEdits({})
    setToast(true)
  }

  const [tLo, tHi] = form?.temp ?? SCALE
  const zoneLeft = Math.min(100, Math.max(0, ((tLo - SCALE[0]) / (SCALE[1] - SCALE[0])) * 100))
  const zoneRight = Math.min(100, Math.max(0, ((tHi - SCALE[0]) / (SCALE[1] - SCALE[0])) * 100))
  const errText = partial ?? error

  return (
    <>
      <main className="body" style={{ gap: 20 }}>
        <p style={{ color: 'var(--ink2)' }}>
          <Phrases text="ค่าที่อยู่ในช่วงนี้ถือว่าปลอดภัย ออกนอกช่วงนานเกิน 5 นาที แอปขึ้นเตือนที่หน้าบ่อและหน้าแจ้งเตือน และแถบเขียวในกราฟใช้ช่วงนี้" />
        </p>
        {!form ? (
          <div className="note"><span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span><span><Phrases text={MISSING} /></span></div>
        ) : (
          <>
            <section className="card" style={{ gap: 16 }}>
              <div className="phead">
                <span className="circ c40 bg-s2"><Icon name="temp" size={22} /></span>
                <h2>อุณหภูมิน้ำ</h2>
              </div>
              <div className="gauge" aria-hidden="true" style={{ height: '1.375rem' }}>
                <span className="zone" style={{ left: `${zoneLeft}%`, width: `${zoneRight - zoneLeft}%`, top: '0.4375rem' }} />
              </div>
              <RangePair
                kind="temp" label="อุณหภูมิ" range={form.temp} busy={busy}
                text={(v) => `${v.toFixed(1)} °C`}
                onStep={(end, d) => edit({ temp: stepRange(form.temp, end, d, 'temp') })}
              />
            </section>
            <section className="card" style={{ gap: 16 }}>
              <div className="phead">
                <span className="circ c40 bg-s2"><Icon name="drop" size={22} /></span>
                <h2>ค่า pH</h2>
              </div>
              <RangePair
                kind="ph" label="ค่า pH " range={form.ph} busy={busy}
                text={(v) => v.toFixed(1)}
                onStep={(end, d) => edit({ ph: stepRange(form.ph, end, d, 'ph') })}
              />
              <Button
                variant="ghost" disabled={busy} style={{ minHeight: 48, fontSize: '1rem' }}
                onClick={() => edit({ temp: [...DEFAULT_RANGES.temp], ph: [...DEFAULT_RANGES.ph] })}
              >
                <Phrases text="ใช้ค่าเริ่มต้น (24–28° · pH 7.0–8.2)" />
              </Button>
            </section>
            <h2 className="gl">แจ้งเตือนเมื่อ</h2>
            <div className="list">
              <div className="row">
                <span className="rt">
                  <b><Phrases text="ค่าออกนอกช่วงปลอดภัย" /></b>
                  <small><Phrases text="ต้องนานเกิน 5 นาที กันเตือนพร่ำเพรื่อ" /></small>
                </span>
                <Switch label="ค่าออกนอกช่วงปลอดภัย" checked={form.alert} disabled={busy} onChange={(v) => edit({ alert: v })} />
              </div>
              <div className="row">
                <span className="rt">
                  <b><Phrases text="ปั๊มถูกตัดหรือถูกล็อก" /></b>
                  <small><Phrases text="เปิดไว้เสมอ เพื่อความปลอดภัยของปลา" /></small>
                </span>
                <span className="lock"><Icon name="lock" size={18} />เปิดตลอด</span>
              </div>
            </div>
          </>
        )}
      </main>
      {toast && <Toast>บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว</Toast>}
      <div className="sticky">
        {errText && <div className="note bad" role="alert"><Icon name="alert" size={22} /><span><Phrases text={errText} /></span></div>}
        {!online && (
          <div className="note">
            <span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span>
            <span><Phrases text="ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้" /></span>
          </div>
        )}
        <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" disabled={!dirty || !online} onClick={press}>บันทึก</Button>
      </div>
    </>
  )
}

export function SafeRangeScreen() {
  const { pond, loading, error, retry } = useCurrentPond()
  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายชื่อบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading) return <Splash />
  return (
    <>
      <header className="appbar">
        <Link className="back" to="/settings" aria-label="กลับไปตั้งค่า" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
        <h1>ช่วงปลอดภัยและการแจ้งเตือน</h1>
      </header>
      {pond && <Body key={pond.id} deviceId={pond.id} />}
      <BottomNav current="settings" />
    </>
  )
}
