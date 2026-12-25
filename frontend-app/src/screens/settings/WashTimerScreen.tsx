import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DetailFrame, FormFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useOnline } from '@/app/useOnline'
import { useUnsavedGuard } from '@/app/unsaved'
import { DURATION_LADDER, stepDuration, type StartPhase } from '@/domain/pumpForm'
import { durationText } from '@/domain/settingsText'
import { sameWashForm, washCfgOutOfRange, washConfigRequest, washCycleText, washFormFrom, washStartText, type WashForm } from '@/domain/wash'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { useBoardSave } from '@/settings/useBoardSave'
import { pondName } from '@/tb/queries'
import { Empty } from '@/ui/Feedback'
import { List, ListRow } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { Stepper } from '@/ui/Stepper'
import { Switch } from '@/ui/Switch'
import { useToast } from '@/ui/Toast'

const MIN_SEC = DURATION_LADDER[0]
const MAX_SEC = DURATION_LADDER[DURATION_LADDER.length - 1]
const MISSING = 'ยังไม่ได้ค่าจากบอร์ด'
const OUT_OF_RANGE = 'ค่าเวลาล้างกรองในบอร์ดอยู่นอกช่วงที่แอปรองรับ (5 วินาที–24 ชม.) แจ้งร้านให้ตรวจการตั้งค่าบนบอร์ด'

const START_OPTIONS: Array<{ value: StartPhase; text: string }> = [
  { value: 'on', text: 'ล้างก่อน' },
  { value: 'off', text: 'เว้นก่อน' },
]

export function WashTimerBody({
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
  const [edits, setEdits] = useState<Partial<WashForm>>({})
  const [saved, setSaved] = useState<{ cfgTs: number | undefined; form: WashForm } | null>(null)

  const attr = live.snapshot.client.cfg_pump
  const raw = attr?.value
  const cfg = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null
  const attrForm = washFormFrom(raw)
  const base = saved && saved.cfgTs === attr?.ts ? saved.form : attrForm
  const form: WashForm | null = base ? { ...base, ...edits } : null
  const dirty = !!(form && base && !sameWashForm(form, base))
  const online = phoneOnline && live.view.online

  const set = <K extends keyof WashForm>(k: K, v: WashForm[K]) => {
    if (!busy) setEdits((e) => ({ ...e, [k]: v }))
  }

  const step = (k: 'onSec' | 'offSec', dir: -1 | 1) => {
    if (!form) return
    set(k, stepDuration(form[k], dir))
  }

  const doSave = async (): Promise<{ ok: boolean }> => {
    if (!cfg || !form) return { ok: false }
    const r = await save('pump.config.set', washConfigRequest(cfg, form))
    if (!r.ok) return { ok: false }
    setSaved({ cfgTs: attr?.ts, form: washFormFrom(r.reply) ?? form })
    setEdits({})
    toast.show('บันทึกแล้ว บอร์ดใช้ค่าใหม่แล้ว', { level: 'done' })
    return { ok: true }
  }

  const guard = useUnsavedGuard(dirty, doSave)
  const frameState: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'

  const body = (
    <div className="st-stack">
      <Note level="info">บอร์ดเปิดรีเลย์ล้างกรองตามเวลานี้ วนไปเรื่อยๆ แยกจากปั๊มน้ำ</Note>
      {!form ? (
        <Note level="warn">{cfg && washCfgOutOfRange(cfg) ? OUT_OF_RANGE : MISSING}</Note>
      ) : (
        <>
          <section className="st-box" aria-label="รอบล้างกรอง">
            <div className="st-cardhead">
              <Heading>รอบล้างกรอง</Heading>
            </div>
            <div className="st-tlist">
              <div className="st-trow">
                <span className="st-flb">ล้างนาน</span>
                <Stepper
                  label="เวลาล้าง"
                  value={form.onSec}
                  text={durationText(form.onSec)}
                  min={MIN_SEC}
                  max={MAX_SEC}
                  busy={busy}
                  onStep={(d) => step('onSec', d)}
                />
              </div>
              <div className="st-trow">
                <span className="st-flb">เว้นระหว่างรอบ</span>
                <Stepper
                  label="เวลาเว้น"
                  value={form.offSec}
                  text={durationText(form.offSec)}
                  min={MIN_SEC}
                  max={MAX_SEC}
                  busy={busy}
                  onStep={(d) => step('offSec', d)}
                />
              </div>
            </div>
            <div className="st-fld" style={{ marginTop: 'var(--sp-12)' }}>
              <span className="st-flb">เริ่มรอบด้วย</span>
              <Segmented
                label="เริ่มรอบด้วย"
                value={form.startPhase}
                options={START_OPTIONS}
                onChange={(v) => !busy && set('startPhase', v)}
              />
            </div>
          </section>

          <Note level="info">{`${washCycleText(form.onSec, form.offSec)} · ${washStartText(form.startPhase, form.onSec, form.offSec)}`}</Note>

          <List>
            <ListRow
              icon="wash"
              tone="wash"
              title="เริ่มรอบเองเมื่อไฟกลับมา"
              detail="ไฟดับแล้วกลับมา บอร์ดเริ่มรอบล้างใหม่เอง"
              trailing={
                <Switch
                  label="เริ่มรอบเองเมื่อไฟกลับมา"
                  checked={form.autoStart}
                  disabled={busy}
                  onChange={(v) => set('autoStart', v)}
                />
              }
            />
          </List>
          <p className="st-hint">
            <Phrases text="ตั้งได้ตั้งแต่ 5 วินาทีถึง 24 ชั่วโมง · บอร์ดใช้ค่าใหม่ทันทีหลังบันทึก" />
          </p>
          {!online && phoneOnline && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้</Note>}
        </>
      )}
      {guard.dialog}
    </div>
  )

  return (
    <FormFrame
      title="ตั้งเวลาล้างกรอง"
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
      {body}
    </FormFrame>
  )
}

export function WashTimerScreen() {
  const { deviceId = '' } = useParams()
  const navigate = useNavigate()
  const { ponds, loading, error, retry } = usePonds()

  if (loading || error) {
    return (
      <DetailFrame title="ตั้งเวลาล้างกรอง" backTo="/settings" state={error ? 'loadError' : 'loading'} onRetry={retry}>
        <div />
      </DetailFrame>
    )
  }

  const pond = ponds.find((p) => p.id === deviceId)
  if (!pond) {
    return (
      <DetailFrame title="ตั้งเวลาล้างกรอง" backTo="/settings">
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

  return <WashTimerBody key={pond.id} deviceId={pond.id} pondTitle={pondName(pond)} />
}
