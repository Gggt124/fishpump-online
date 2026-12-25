import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DetailFrame, FormFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useUnsavedGuard } from '@/app/unsaved'
import { useOnline } from '@/app/useOnline'
import { DURATION_LADDER, pumpCfgOutOfRange, pumpConfigRequest, pumpFormFrom, samePumpForm, stepDuration, type PumpForm, type StartPhase } from '@/domain/pumpForm'
import { durationText } from '@/domain/settingsText'
import { num } from '@/domain/values'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { useBoardSave } from '@/settings/useBoardSave'
import { pondName } from '@/tb/queries'
import { Badge } from '@/ui/Badge'
import { Empty } from '@/ui/Feedback'
import { List, ListRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { Stepper } from '@/ui/Stepper'
import { Switch } from '@/ui/Switch'
import { useToast } from '@/ui/Toast'

const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const OUT_OF_RANGE = 'ค่าในบอร์ดอยู่นอกช่วงที่แอปแก้ได้ โทรหาร้าน'
const MIN_SEC = DURATION_LADDER[0]
const MAX_SEC = DURATION_LADDER[DURATION_LADDER.length - 1]
const START_OPTIONS: Array<{ value: StartPhase; text: string }> = [
  { value: 'on', text: 'เปิดปั๊ม' },
  { value: 'off', text: 'พักก่อน' },
]

type Cfg = Record<string, unknown>
type DurationKey = 'set1On' | 'set1Off' | 'set2On' | 'set2Off'

export function PumpTimerBody({
  deviceId,
  pondTitle,
  backTo = '/settings',
  backState,
}: {
  deviceId: string
  pondTitle: string
  backTo?: string
  backState?: unknown
}) {
  const Heading = useLayout() === 'phone' ? 'h2' : 'h3'
  const live = usePond(deviceId)
  const phoneOnline = useOnline()
  const toast = useToast()
  const { save, busy, error } = useBoardSave(deviceId)
  const [edits, setEdits] = useState<Partial<PumpForm>>({})
  const [saved, setSaved] = useState<{ cfgTs: number | undefined; form: PumpForm } | null>(null)

  const attr = live.snapshot.client.cfg_pump
  const cfg = attr?.value && typeof attr.value === 'object' ? (attr.value as Cfg) : null
  const boardForm = pumpFormFrom(cfg)
  const base = saved && saved.cfgTs === attr?.ts ? saved.form : boardForm
  const form = base ? { ...base, ...edits } : null
  const dirty = !!base && !!form && !samePumpForm(base, form)
  const online = phoneOnline && live.view.online
  const activeSet = num(live.snapshot.telemetry.pump_active_set)

  const set = <K extends keyof PumpForm>(key: K, value: PumpForm[K]) => {
    if (!busy) setEdits((e) => ({ ...e, [key]: value }))
  }
  const step = (key: DurationKey, dir: -1 | 1) => {
    const now = form?.[key]
    if (typeof now === 'number') set(key, stepDuration(now, dir))
  }

  const doSave = async (): Promise<{ ok: boolean }> => {
    if (!cfg || !form) return { ok: false }
    const r = await save('pump.config.set', pumpConfigRequest(cfg, form))
    if (!r.ok) return { ok: false }
    setSaved({ cfgTs: attr?.ts, form: pumpFormFrom(r.reply) ?? form })
    setEdits({})
    toast.show('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว', { level: 'done' })
    return { ok: true }
  }

  const guard = useUnsavedGuard(dirty, doSave)
  const frameState: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'

  const timerCard = (n: 1 | 2, f: PumpForm) => {
    const on = f[`set${n}On`]
    const off = f[`set${n}Off`]
    const start = f[`set${n}Start`]
    return (
      <section className="st-box" key={n} aria-label={`ชุดเวลา ${n}`}>
        <div className="st-cardhead">
          <div>
            <Heading>{`ชุดเวลา ${n}`}</Heading>
            <p className="st-hint">{n === 1 ? 'ใช้ตอนลูกลอยอยู่ล่าง' : 'ใช้ตอนลูกลอยยกขึ้น'}</p>
          </div>
          {activeSet === n && <Badge level="ok">ใช้อยู่ตอนนี้</Badge>}
        </div>
        <div className="st-tlist">
          <div className="st-trow">
            <span className="st-flb">เปิด</span>
            <Stepper
              label={`ชุดเวลา ${n} เปิด`}
              value={on}
              text={durationText(on)}
              min={MIN_SEC}
              max={MAX_SEC}
              busy={busy}
              onStep={(d) => step(`set${n}On`, d)}
            />
          </div>
          <div className="st-trow">
            <span className="st-flb">พัก</span>
            <Stepper
              label={`ชุดเวลา ${n} พัก`}
              value={off}
              text={durationText(off)}
              min={MIN_SEC}
              max={MAX_SEC}
              busy={busy}
              onStep={(d) => step(`set${n}Off`, d)}
            />
          </div>
        </div>
        <div className="st-fld" style={{ marginTop: 'var(--sp-12)' }}>
          <span className="st-flb">เริ่มรอบด้วย</span>
          <Segmented
            label={`ชุดเวลา ${n} เริ่มรอบด้วย`}
            value={start}
            options={START_OPTIONS}
            onChange={(v) => !busy && set(`set${n}Start`, v)}
          />
        </div>
      </section>
    )
  }

  return (
    <FormFrame
      title="ตั้งเวลาปั๊ม"
      subtitle={pondTitle}
      backTo={backTo}
      backState={backState}
      state={frameState}
      onRetry={live.reload}
      save={{
        label: 'บันทึกลงบอร์ด',
        busy,
        error,
        disabled: !dirty || !online,
        onSave: () => void doSave(),
      }}
    >
      <div className="st-stack">
        <Note level="info">บอร์ดสลับชุดเวลาเองตามลูกลอยในบ่อ</Note>
        {!form ? (
          <Note level="warn">{cfg && pumpCfgOutOfRange(cfg) ? OUT_OF_RANGE : MISSING}</Note>
        ) : (
          <>
            {timerCard(1, form)}
            {timerCard(2, form)}
            <List>
              <ListRow
                icon="powerbtn"
                tone="pump"
                title="เปิดเองเมื่อไฟกลับมา"
                detail="ปั๊มน้ำเริ่มรอบใหม่เองหลังไฟกลับมา"
                trailing={
                  <Switch
                    label="เปิดเองเมื่อไฟกลับมา"
                    checked={form.autoStart}
                    disabled={busy}
                    onChange={(v) => set('autoStart', v)}
                  />
                }
              />
            </List>
            <p className="st-hint">
              <Phrases text="ตั้งได้ตั้งแต่ 5 วินาทีถึง 24 ชั่วโมง ถ้าเปิดสั้นเกินไป น้ำอาจหมุนเวียนไม่พอ · บอร์ดใช้ค่าใหม่ทันทีหลังบันทึก" />
            </p>
            {!online && phoneOnline && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้</Note>}
          </>
        )}
        {guard.dialog}
      </div>
    </FormFrame>
  )
}

export function PumpTimerScreen() {
  const { deviceId = '' } = useParams()
  const navigate = useNavigate()
  const { ponds, loading, error, retry } = usePonds()

  if (loading || error) {
    return (
      <DetailFrame title="ตั้งเวลาปั๊ม" backTo="/settings" state={error ? 'loadError' : 'loading'} onRetry={retry}>
        <div />
      </DetailFrame>
    )
  }

  const pond = ponds.find((p) => p.id === deviceId)
  if (!pond) {
    return (
      <DetailFrame title="ตั้งเวลาปั๊ม" backTo="/settings">
        <Empty
          icon="pond"
          tone="idle"
          title="ไม่พบบ่อนี้ในบัญชี"
          detail="เปิดตั้งค่าจากหน้าตั้งค่า แล้วเลือกบ่อที่ต้องการ"
          action={{ label: 'กลับไปตั้งค่า', onClick: () => navigate('/settings') }}
        />
      </DetailFrame>
    )
  }

  return <PumpTimerBody key={pond.id} deviceId={pond.id} pondTitle={pondName(pond)} />
}
