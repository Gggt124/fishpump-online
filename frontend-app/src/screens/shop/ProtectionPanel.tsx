// Board จ2: the dry-run guard the technician sets, and measuring how long water takes to reach the pump.
// Everything is sent through the shop path (useShopSave); a board without limits or values is read only.
import { useEffect, useId, useState } from 'react'
import { SHOP_METHOD } from '@/domain/permissions'
import { dryRunState } from '@/domain/values'
import { primeHitCeiling, protectionFrom, protectionRequest, stepIn, type ProtectionForm } from '@/domain/shopForms'
import type { PondLive } from '@/pond/usePond'
import { useShopSave } from '@/shop/useShopSave'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/legacy/Button'
import { Sheet } from '@/ui/legacy/Sheet'
import { Stepper } from '@/ui/legacy/Stepper'
import { Switch } from '@/ui/legacy/Switch'
import { Toast } from '@/ui/legacy/Toast'
import { Field, None, Note, useFlash } from './parts'
import { useDraft } from './useDraft'

const OFFLINE_TEXT = 'ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'
const MEASURE_EVERY_MS = 2000
// the board refuses a measure while the dry-run guard holds the pump (dry_run_guard_measure_start)
const HELD_TEXT = {
  locked: 'ปั๊มถูกล็อกจากการกันเดินแห้ง ปลดล็อกปั๊มก่อนจึงวัดได้',
  wait: 'ปั๊มกำลังรอลองใหม่หลังเดินแห้ง รอให้ครบเวลาก่อนจึงวัดได้',
} as const

type Measure = { state: string; elapsedSec: number; suggested: number | null }

function readMeasure(reply: Record<string, unknown> | null): Measure | null {
  const state = reply?.state
  if (typeof state !== 'string') return null
  const ms = reply?.elapsed_ms
  const sug = reply?.suggested_prime_sec
  return {
    state,
    elapsedSec: typeof ms === 'number' && Number.isFinite(ms) ? Math.round(ms / 1000) : 0,
    suggested: typeof sug === 'number' && Number.isFinite(sug) ? sug : null,
  }
}

export function ProtectionPanel({ deviceId, live, offline }: { deviceId: string; live: PondLive; offline: boolean }) {
  const tb = useTb()
  const save = useShopSave(deviceId)
  const measureSave = useShopSave(deviceId)
  const base = protectionFrom(live.snapshot.client.cfg_protection?.value)
  const draft = useDraft(base?.form ?? null)
  const [asking, setAsking] = useState(false)
  const [toast, flash] = useFlash()
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [measureError, setMeasureError] = useState(false)
  const titleId = useId()
  const dry = dryRunState(live.snapshot.telemetry.dry_run_state)
  const held = dry === 'locked' || dry === 'wait' ? HELD_TEXT[dry] : null

  // one read of the last measurement, then every 2 s while it runs
  const running = measure?.state === 'running'
  useEffect(() => {
    if (offline) return
    let alive = true
    const read = async () => {
      const r = await tb.rpc(deviceId, 'protection.measure.get')
      if (!alive) return
      if (!r.ok) {
        // one failed look says nothing about the board: keep what is known
        setMeasureError(true)
        return
      }
      setMeasureError(false)
      setMeasure(readMeasure(r.reply))
    }
    if (!running) {
      void read()
      return () => {
        alive = false
      }
    }
    const t = setInterval(() => void read(), MEASURE_EVERY_MS)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [tb, deviceId, offline, running])

  const body = (() => {
    if (!base) return <p><None /></p>
    const { limits } = base
    const form = draft.form ?? base.form
    const readOnly = limits === null
    const dirty = draft.dirty
    const edit = (patch: Partial<ProtectionForm>) => draft.edit({ ...form, ...patch })
    const step = (key: 'primeSec' | 'dryTripSec' | 'retryWaitMin' | 'maxRetries', range: 'primeSec' | 'dryTripSec' | 'retryWaitMin' | 'maxRetries') => (dir: -1 | 1) =>
      limits && edit({ [key]: stepIn(form[key], dir, limits[range]) })
    const stepper = (label: string, key: 'primeSec' | 'dryTripSec' | 'retryWaitMin' | 'maxRetries', unit: string) => (
      <Field label={label}>
        <Stepper
          label={label}
          value={form[key]}
          text={`${form[key]} ${unit}`}
          onStep={step(key, key)}
          min={readOnly || form[key] <= limits![key][0]}
          max={readOnly || form[key] >= limits![key][1]}
        />
      </Field>
    )
    const doSave = async () => {
      const r = await save.save(SHOP_METHOD.protection, protectionRequest(form))
      if (r.ok) {
        draft.accept(form)
        flash()
      }
    }
    const startOrStop = async (action: 'start' | 'stop') => {
      const r = await measureSave.save(SHOP_METHOD.measure, { action })
      if (r.ok) setMeasure(readMeasure(r.reply) ?? { state: action === 'start' ? 'running' : 'stopped', elapsedSec: 0, suggested: null })
    }
    const ceiling = !!limits && measure?.state === 'done' && measure.suggested !== null && primeHitCeiling(measure.suggested, limits)
    return (
      <>
        {(base.source === 'clamped' || base.source === 'defaults_after_error') && (
          <Note level="warn" text="ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย บอร์ดปรับให้อยู่ในขีดแล้ว แจ้งช่างให้ตรวจ" />
        )}
        {base.source === 'defaults' && <Note level="warn" text="บอร์ดยังใช้ค่าตั้งต้น ช่างยังไม่ได้ตั้งให้เหมาะกับบ่อนี้" />}
        {readOnly && <Note level="warn" text="บอร์ดรุ่นนี้ไม่บอกขีดปลอดภัย อัปเดตบอร์ดก่อนแก้ค่า" />}
        <div className="swrow">
          <span>เปิดการกันปั๊มเดินแห้ง</span>
          <Switch
            label="เปิดการกันปั๊มเดินแห้ง"
            checked={form.enabled}
            disabled={readOnly}
            onChange={(on) => (on ? edit({ enabled: true }) : setAsking(true))}
          />
        </div>
        <div className="g2">
          {stepper('รอน้ำขึ้นหลังเปิดปั๊ม', 'primeSec', 'วินาที')}
          {stepper('ตัดปั๊มเมื่อไม่มีน้ำนาน', 'dryTripSec', 'วินาที')}
          {stepper('รอแล้วลองใหม่', 'retryWaitMin', 'นาที')}
          {stepper('ลองใหม่สูงสุด', 'maxRetries', 'ครั้ง')}
        </div>
        <div className="swrow">
          <span>เว้นนานขึ้นทุกครั้งที่ลอง</span>
          <Switch label="เว้นนานขึ้นทุกครั้งที่ลอง" checked={form.retryBackoff} disabled={readOnly} onChange={(v) => edit({ retryBackoff: v })} />
        </div>
        {limits && (
          <p className="when">{`ช่วงที่บอร์ดรับ: รอน้ำขึ้น ${limits.primeSec[0]}–${limits.primeSec[1]} วินาที · ตัดปั๊ม ${limits.dryTripSec[0]}–${limits.dryTripSec[1]} วินาที`}</p>
        )}
        {measure?.state === 'running' && <Note icon="clock" text={`กำลังวัด ${measure.elapsedSec} วินาที`} />}
        {measure?.state === 'done' && measure.suggested !== null && (
          <Note icon="clock" text={`วัดจริงล่าสุด: น้ำขึ้นถึงปั๊มใน ${measure.elapsedSec} วินาที ค่าแนะนำคือ ${measure.suggested} วินาที`} />
        )}
        {ceiling && <Note level="warn" text="น้ำเข้าท่อช้าเกินไป ให้ตรวจท่อและปั๊ม" />}
        {measure?.state === 'no_flow' && <Note level="warn" text="ไม่เห็นน้ำไหลเลยระหว่างวัด ตรวจท่อและปั๊ม" />}
        {measure?.state === 'stopped' && <Note text="หยุดวัดแล้ว" />}
        {measureError && <Note level="warn" text="อ่านผลการวัดไม่ได้" />}
        {held && !running && <Note level="warn" text={held} />}
        {measureSave.error && <Note level="bad" alert text={measureSave.error} />}
        {offline && <Note level="warn" text={OFFLINE_TEXT} />}
        {save.error && <Note level="bad" alert text={save.error} />}
        <div className="acts">
          {running ? (
            <Button variant="ghost" small busy={measureSave.busy} busyText="กำลังส่งถึงบอร์ด…" onClick={() => void startOrStop('stop')}>หยุดวัด</Button>
          ) : (
            <Button variant="ghost" small disabled={offline || readOnly || !!held} busy={measureSave.busy} busyText="กำลังส่งถึงบอร์ด…" onClick={() => void startOrStop('start')}>วัดเวลาน้ำขึ้นใหม่</Button>
          )}
          {!ceiling && measure?.state === 'done' && measure.suggested !== null && limits && (
            <Button variant="ghost" small disabled={readOnly} onClick={() => edit({ primeSec: stepIn(measure.suggested!, 1, limits.primeSec, 0) })}>ใช้ค่าแนะนำ</Button>
          )}
          {!readOnly && (
            <Button variant="primary" small disabled={!dirty || offline} busy={save.busy} busyText="กำลังส่งถึงบอร์ด…" onClick={() => void doSave()}>บันทึก</Button>
          )}
        </div>
        <Sheet open={asking} onClose={() => setAsking(false)} labelledBy={titleId}>
          <h2 id={titleId}>ปิดการกันปั๊มเดินแห้งไหม?</h2>
          <p>ถ้าน้ำไม่ไหล ปั๊มจะเดินแห้งจนไหม้ได้ ใช้เฉพาะตอนซ่อม</p>
          <Button variant="danger" onClick={() => { edit({ enabled: false }); setAsking(false) }}>ปิดการกัน</Button>
          <Button variant="secondary" onClick={() => setAsking(false)}>ไม่ปิด</Button>
        </Sheet>
        {toast && <Toast>บอร์ดใช้ค่าใหม่แล้ว</Toast>}
      </>
    )
  })()

  return (
    <section className="panel" aria-label="กันปั๊มเดินแห้ง">
      <div className="ph2"><h2>กันปั๊มเดินแห้ง</h2><span className="st ok">ช่างแก้ได้</span></div>
      <div className="pbody">{body}</div>
    </section>
  )
}
