import { useLocation } from 'react-router'
import { DetailFrame, FormFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { pondBackStateOf } from '@/app/safeFrom'
import { useUnsavedGuard } from '@/app/unsaved'
import { useOnline } from '@/app/useOnline'
import { durationText } from '@/domain/format'
import { SHOP_METHOD } from '@/domain/permissions'
import { asObject, coolingFrom, coolingRequest, coolingStored, curveProblem, stepIn } from '@/domain/shopForms'
import { usePondLive } from '@/pond/usePondLive'
import { useShopSave } from '@/shop/useShopSave'
import { Button } from '@/ui/Button'
import { Empty } from '@/ui/Feedback'
import { KeyValueRow, List, SectionHeader } from '@/ui/List'
import { Note } from '@/ui/Note'
import { Stepper } from '@/ui/Stepper'
import { useToast } from '@/ui/Toast'
import { CoolingCurveChart } from './CoolingCurveChart'
import { useDraft } from './useDraft'

const TEMP_RANGE: [number, number] = [-50, 150]
const PCT_RANGE: [number, number] = [0, 100]

/** F Shop Cooling curve panel (`/shop/pond/:deviceId/cooling`). */
export function CoolingPanel() {
  const live = usePondLive()
  const deviceId = live.pondId
  const layout = useLayout()
  const location = useLocation()
  const phoneOnline = useOnline()
  const toast = useToast()
  const save = useShopSave(deviceId)

  const attr = live.snapshot.client.cfg_cooling?.value
  const base = coolingFrom(attr)
  const cfg = asObject(attr)
  const draft = useDraft(base?.form ?? null)

  const offline = !live.view.online || !phoneOnline
  const backTo = `/shop/pond/${deviceId}?tab=tech`
  const backState = pondBackStateOf(location.state)
  const frameState: FrameState = !phoneOnline ? 'phoneOffline' : 'ready'

  const form = draft.form ?? base?.form ?? null
  const limits = base?.limits ?? null
  const problem = form && limits ? curveProblem(form, limits) : null
  const dirty = !!base && !!cfg && draft.dirty

  const performSave = async (): Promise<{ ok: boolean }> => {
    if (!form || !limits || !cfg || problem || offline) return { ok: false }
    const r = await save.save(SHOP_METHOD.cooling, coolingRequest(cfg, form, limits))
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

  if (!base || !cfg || !form || !limits) {
    const stored = coolingStored(attr)
    if (!stored) {
      return (
        <DetailFrame title="กราฟความเย็น" subtitle={live.name} backTo={backTo} backState={backState} state={frameState}>
          <Empty icon="cool" tone="off" title="ยังไม่ได้ค่าจากบอร์ด" />
          {unsavedDialog}
        </DetailFrame>
      )
    }
    const maxV = Math.max(...stored.points.map((p) => p.volts), 10)
    return (
      <DetailFrame title="กราฟความเย็น" subtitle={live.name} backTo={backTo} backState={backState} state={frameState}>
        <div className="shop-stack">
          <Note level="warn">บอร์ดรุ่นนี้ไม่บอกขีดปลอดภัย อัปเดตบอร์ดก่อนแก้ค่า</Note>
          <CoolingCurveChart
            points={stored.points.map((p) => ({ tempC: p.tempC, pct: Math.round((p.volts / maxV) * 100) }))}
            minOffSec={stored.minOffSec}
          />
          <List>
            {stored.points.map((p, i) => (
              <KeyValueRow key={i} label={`${p.tempC.toFixed(1)}°`} value={`${p.volts} V`} numeric />
            ))}
          </List>
          {stored.minOffSec !== null && (
            <p className="shop-cap">{`พักคอมเพรสเซอร์หลังปิด ${durationText(stored.minOffSec)}`}</p>
          )}
        </div>
        {unsavedDialog}
      </DetailFrame>
    )
  }

  const setPoint = (i: number, patch: { tempC?: number; pct?: number }) =>
    draft.edit({ ...form, points: form.points.map((p, j) => (j === i ? { ...p, ...patch } : p)) })
  const last = form.points[form.points.length - 1]

  return (
    <FormFrame
      title="กราฟความเย็น"
      subtitle={live.name}
      backTo={backTo}
      backState={backState}
      state={frameState}
      save={{
        label: 'บันทึกลงบอร์ด',
        busy: save.busy,
        error: save.error,
        disabled: !!problem || !dirty || offline,
        onSave: () => void onSaveClick(),
      }}
    >
      <div className="shop-stack">
        <p className="shop-cap">ชิลเลอร์เพิ่มแรงตามอุณหภูมิน้ำ ระหว่างจุดบอร์ดไล่แรงให้เอง</p>

        <CoolingCurveChart points={form.points} minOffSec={form.minOffSec} />

        <SectionHeader
          title={`จุดบนกราฟ · ${form.points.length}`}
          action={
            form.points.length < limits.maxPoints
              ? {
                  label: 'เพิ่มจุด',
                  icon: 'add',
                  onClick: () =>
                    draft.edit({
                      ...form,
                      points: [...form.points, { tempC: Math.min(TEMP_RANGE[1], last.tempC + 1), pct: last.pct }],
                    }),
                }
              : undefined
          }
        />

        <List>
          {form.points.map((p, i) => (
            <div key={i} className="shop-cpt">
              <div className="shop-cpt-hd">
                <b className="num">{`จุด ${i + 1}`}</b>
                {form.points.length > limits.minPoints && (
                  <Button
                    variant="link"
                    size="sm"
                    icon="trash"
                    aria-label={`ลบจุด ${i + 1}`}
                    onClick={() => draft.edit({ ...form, points: form.points.filter((_, j) => j !== i) })}
                  >
                    ลบจุด
                  </Button>
                )}
              </div>
              <div className="shop-cpg">
                <div className="shop-cpt-fld">
                  <span className="shop-cap">อุณหภูมิน้ำ</span>
                  <Stepper
                    label={`อุณหภูมิจุดที่ ${i + 1}`}
                    value={p.tempC}
                    text={`${p.tempC.toFixed(1)}°`}
                    min={TEMP_RANGE[0]}
                    max={TEMP_RANGE[1]}
                    onStep={(d) => setPoint(i, { tempC: stepIn(p.tempC, d, TEMP_RANGE, 0.5) })}
                  />
                </div>
                <div className="shop-cpt-fld">
                  <span className="shop-cap">แรงทำความเย็น</span>
                  <Stepper
                    label={`แรงจุดที่ ${i + 1}`}
                    value={p.pct}
                    text={`${p.pct}%`}
                    min={PCT_RANGE[0]}
                    max={PCT_RANGE[1]}
                    onStep={(d) => setPoint(i, { pct: stepIn(p.pct, d, PCT_RANGE, 10) })}
                  />
                </div>
              </div>
            </div>
          ))}
        </List>

        <List>
          <div className="row shop-stp-row">
            <span className="rtx">
              <span className="rt">พักคอมเพรสเซอร์หลังปิด</span>
              <span className="rd">กันชิลเลอร์ติดดับถี่</span>
            </span>
            <Stepper
              label="พักคอมเพรสเซอร์หลังปิด"
              value={form.minOffSec}
              text={durationText(form.minOffSec)}
              min={limits.minOff[0]}
              max={limits.minOff[1]}
              onStep={(d) => draft.edit({ ...form, minOffSec: stepIn(form.minOffSec, d, limits.minOff, 60) })}
            />
          </div>
        </List>

        {problem && <Note level="warn">{problem}</Note>}
        {!live.view.online && <Note level="warn">ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้</Note>}
      </div>
      {unsavedDialog}
    </FormFrame>
  )
}
