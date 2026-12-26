import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { DetailFrame, FormFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { pondBackStateOf } from '@/app/safeFrom'
import { useUnsavedGuard } from '@/app/unsaved'
import { useOnline } from '@/app/useOnline'
import { SHOP_METHOD } from '@/domain/permissions'
import { primeHitCeiling, protectionFrom, protectionRequest, stepIn, type ProtectionForm } from '@/domain/shopForms'
import { dryRunState } from '@/domain/values'
import { usePondLive } from '@/pond/usePondLive'
import { useShopSave } from '@/shop/useShopSave'
import { useTb } from '@/tb/context'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { List } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Stepper } from '@/ui/Stepper'
import { Switch } from '@/ui/Switch'
import { useToast } from '@/ui/Toast'
import { useDraft } from './useDraft'

const OFFLINE_TEXT = 'ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้'
const MEASURE_EVERY_MS = 2000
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

/** F Shop Guard edit panel (`/shop/pond/:deviceId/guard`). */
export function ProtectionPanel() {
  const live = usePondLive()
  const deviceId = live.pondId
  const tb = useTb()
  const layout = useLayout()
  const location = useLocation()
  const phoneOnline = useOnline()
  const toast = useToast()
  const save = useShopSave(deviceId)
  const measureSave = useShopSave(deviceId)

  const base = protectionFrom(live.snapshot.client.cfg_protection?.value)
  const draft = useDraft(base?.form ?? null)
  const [asking, setAsking] = useState(false)
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [measureError, setMeasureError] = useState(false)

  const offline = !live.view.online || !phoneOnline
  const dry = dryRunState(live.snapshot.telemetry.dry_run_state)
  const held = dry === 'locked' || dry === 'wait' ? HELD_TEXT[dry] : null
  const running = measure?.state === 'running'

  useEffect(() => {
    if (!live.view.online) return
    let alive = true
    const read = async () => {
      const r = await tb.rpc(deviceId, 'protection.measure.get')
      if (!alive) return
      if (!r.ok) {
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
  }, [tb, deviceId, live.view.online, running])

  const backTo = `/shop/pond/${deviceId}?tab=tech`
  const backState = pondBackStateOf(location.state)
  const frameState: FrameState = !phoneOnline ? 'phoneOffline' : 'ready'

  const limits = base?.limits ?? null
  const readOnly = !base || limits === null
  const form = draft.form ?? base?.form ?? null
  const dirty = !readOnly && draft.dirty

  const performSave = async (): Promise<{ ok: boolean }> => {
    if (!form || readOnly || offline) return { ok: false }
    const r = await save.save(SHOP_METHOD.protection, protectionRequest(form))
    if (r.ok) {
      draft.accept(form)
      toast.show('บอร์ดใช้ค่าใหม่แล้ว', { level: 'done' })
      return { ok: true }
    }
    return { ok: false }
  }

  const { dialog: unsavedDialog, leave } = useUnsavedGuard(dirty, performSave)

  const onSaveClick = async () => {
    const r = await performSave()
    if (r.ok && layout === 'phone') leave(backTo, backState ? { state: backState } : undefined)
  }

  if (!base || !form || readOnly) {
    return (
      <DetailFrame title="กันปั๊มเดินแห้ง" subtitle={live.name} backTo={backTo} backState={backState} state={frameState}>
        <div className="shop-stack">
          {!base ? (
            <Empty icon="guard" tone="off" title="ยังไม่ได้ค่าจากบอร์ด" />
          ) : (
            <>
              <Note level="warn">บอร์ดรุ่นนี้ไม่บอกขีดปลอดภัย อัปเดตบอร์ดก่อนแก้ค่า</Note>
              <List>
                <div className="row">
                  <span className="rtx">
                    <span className="rt">เปิดการกันปั๊มเดินแห้ง</span>
                    <span className="rd">{form?.enabled ? 'เปิดอยู่' : 'ปิดอยู่'}</span>
                  </span>
                  <Switch label="เปิดการกันปั๊มเดินแห้ง" checked={!!form?.enabled} disabled onChange={() => {}} />
                </div>
              </List>
            </>
          )}
        </div>
        {unsavedDialog}
      </DetailFrame>
    )
  }

  const edit = (patch: Partial<ProtectionForm>) => draft.edit({ ...form, ...patch })
  const step = (key: 'primeSec' | 'dryTripSec' | 'retryWaitMin' | 'maxRetries') => (dir: -1 | 1) =>
    edit({ [key]: stepIn(form[key], dir, limits[key]) })

  const startOrStop = async (action: 'start' | 'stop') => {
    const r = await measureSave.save(SHOP_METHOD.measure, { action })
    if (r.ok) setMeasure(readMeasure(r.reply) ?? { state: action === 'start' ? 'running' : 'stopped', elapsedSec: 0, suggested: null })
  }

  const ceiling = measure?.state === 'done' && measure.suggested !== null && primeHitCeiling(measure.suggested, limits)

  return (
    <FormFrame
      title="กันปั๊มเดินแห้ง"
      subtitle={live.name}
      backTo={backTo}
      backState={backState}
      state={frameState}
      save={{
        label: 'บันทึกลงบอร์ด',
        busy: save.busy,
        error: save.error,
        disabled: !dirty || offline,
        onSave: () => void onSaveClick(),
      }}
    >
      <div className="shop-stack">
        {(base.source === 'clamped' || base.source === 'defaults_after_error') && (
          <Note level="warn">ค่าบางตัวในบอร์ดเคยตั้งไว้นอกขีดปลอดภัย บอร์ดปรับให้อยู่ในขีดแล้ว แจ้งร้านให้ตรวจ</Note>
        )}
        {base.source === 'defaults' && (
          <Note level="warn">บอร์ดยังใช้ค่าตั้งต้น ร้านยังไม่ได้ตั้งให้เหมาะกับบ่อนี้</Note>
        )}

        <List>
          <div className="row">
            <span className="rico t-guard">
              <Icon name="guard" size={22} style={form.enabled ? 'duo' : 'line'} tone={form.enabled ? 'guard' : undefined} />
            </span>
            <span className="rtx">
              <span className="rt">เปิดการกันปั๊มเดินแห้ง</span>
              <span className="rd">ตัดปั๊มเมื่อน้ำไม่ไหลผ่าน กันปั๊มไหม้</span>
            </span>
            <Switch
              label="เปิดการกันปั๊มเดินแห้ง"
              checked={form.enabled}
              onChange={(on) => (on ? edit({ enabled: true }) : setAsking(true))}
            />
          </div>
        </List>

        {!form.enabled && (
          <Note level="bad">ปิดอยู่ · ถ้าน้ำไม่ไหล ปั๊มจะเดินแห้งจนไหม้ได้ ใช้เฉพาะตอนซ่อม</Note>
        )}

        <List>
          <div className="row shop-stp-row">
            <span className="rtx"><span className="rt">รอน้ำขึ้นหลังเปิดปั๊ม</span></span>
            <Stepper
              label="รอน้ำขึ้นหลังเปิดปั๊ม"
              value={form.primeSec}
              text={`${form.primeSec} วินาที`}
              min={limits.primeSec[0]}
              max={limits.primeSec[1]}
              onStep={step('primeSec')}
            />
          </div>
          <div className="row shop-stp-row">
            <span className="rtx"><span className="rt">ตัดปั๊มเมื่อไม่มีน้ำนาน</span></span>
            <Stepper
              label="ตัดปั๊มเมื่อไม่มีน้ำนาน"
              value={form.dryTripSec}
              text={`${form.dryTripSec} วินาที`}
              min={limits.dryTripSec[0]}
              max={limits.dryTripSec[1]}
              onStep={step('dryTripSec')}
            />
          </div>
          <div className="row shop-stp-row">
            <span className="rtx"><span className="rt">รอแล้วลองใหม่</span></span>
            <Stepper
              label="รอแล้วลองใหม่"
              value={form.retryWaitMin}
              text={`${form.retryWaitMin} นาที`}
              min={limits.retryWaitMin[0]}
              max={limits.retryWaitMin[1]}
              onStep={step('retryWaitMin')}
            />
          </div>
          <div className="row shop-stp-row">
            <span className="rtx"><span className="rt">ลองใหม่สูงสุด</span></span>
            <Stepper
              label="ลองใหม่สูงสุด"
              value={form.maxRetries}
              text={`${form.maxRetries} ครั้ง`}
              min={limits.maxRetries[0]}
              max={limits.maxRetries[1]}
              onStep={step('maxRetries')}
            />
          </div>
          <div className="row">
            <span className="rtx">
              <span className="rt">เว้นนานขึ้นทุกครั้งที่ลอง</span>
            </span>
            <Switch
              label="เว้นนานขึ้นทุกครั้งที่ลอง"
              checked={form.retryBackoff}
              onChange={(v) => edit({ retryBackoff: v })}
            />
          </div>
        </List>

        <div className="shop-meas" role="group" aria-label="วัดเวลาน้ำขึ้นจริง">
          <span className="rico t-blue">
            <Icon name="clock" size={22} style="duo" tone="blue" />
          </span>
          <div className="rtx">
            {running ? (
              <>
                <span className="rt">{`กำลังวัด ${measure.elapsedSec} วินาที`}</span>
                <span className="rd">รอน้ำไหลผ่านปั๊ม…</span>
              </>
            ) : measure?.state === 'done' && measure.suggested !== null ? (
              <>
                <span className="rt">{`น้ำขึ้นถึงปั๊มใน ${measure.elapsedSec} วินาที`}</span>
                <span className="rd">{`ค่าแนะนำคือ ${measure.suggested} วินาที`}</span>
              </>
            ) : (
              <>
                <span className="rt">วัดเวลาน้ำขึ้นจริง</span>
                <span className="rd">เปิดปั๊มแล้วจับเวลาจนน้ำไหลผ่าน ใช้ตั้ง &quot;รอน้ำขึ้น&quot; ให้พอดี</span>
              </>
            )}
          </div>
          <div className="shop-meas-acts">
            {running ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={offline || measureSave.busy}
                busy={measureSave.busy}
                busyText="กำลังส่ง…"
                onClick={() => void startOrStop('stop')}
              >
                หยุดวัด
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={offline || !!held}
                busy={measureSave.busy}
                busyText="กำลังส่ง…"
                onClick={() => void startOrStop('start')}
              >
                เริ่มวัด
              </Button>
            )}
            {!ceiling && measure?.state === 'done' && measure.suggested !== null && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => edit({ primeSec: stepIn(measure.suggested!, 1, limits.primeSec, 0) })}
              >
                ใช้ค่าแนะนำ
              </Button>
            )}
          </div>
        </div>

        <p className="shop-cap num">
          {`ช่วงที่บอร์ดรับ: รอน้ำขึ้น ${limits.primeSec[0]}–${limits.primeSec[1]} วินาที · ตัดปั๊ม ${limits.dryTripSec[0]}–${limits.dryTripSec[1]} วินาที`}
        </p>

        {ceiling && <Note level="warn">น้ำเข้าท่อช้าเกินไป ให้ตรวจท่อและปั๊ม</Note>}
        {measure?.state === 'no_flow' && <Note level="warn">ไม่เห็นน้ำไหลเลยระหว่างวัด ตรวจท่อและปั๊ม</Note>}
        {measure?.state === 'stopped' && <Note>หยุดวัดแล้ว</Note>}
        {measureError && <Note level="warn">อ่านผลการวัดไม่ได้</Note>}
        {held && !running && <Note level="warn">{held}</Note>}
        {measureSave.error && <Note level="bad">{measureSave.error}</Note>}
        {!live.view.online && <Note level="warn">{OFFLINE_TEXT}</Note>}
      </div>

      <Dialog
        open={asking}
        title="ปิดการกันปั๊มเดินแห้งไหม?"
        detail="ถ้าน้ำไม่ไหล ปั๊มจะเดินแห้งจนไหม้ได้ ใช้เฉพาะตอนซ่อม"
        confirm={{
          label: 'ปิดการกัน',
          variant: 'danger',
          onClick: () => {
            edit({ enabled: false })
            setAsking(false)
          },
        }}
        cancel={{ label: 'ไม่ปิด', onClick: () => setAsking(false) }}
      />
      {unsavedDialog}
    </FormFrame>
  )
}
