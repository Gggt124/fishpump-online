// Board จ2: the cooling curve the technician sets. Sent through the shop path; the stored millivolts and
// polarity travel back unchanged (see coolingRequest). Without values from the board it is read only.
import { durationText } from '@/domain/format'
import { SHOP_METHOD } from '@/domain/permissions'
import { asObject, coolingFrom, coolingStored, coolingRequest, curveProblem, stepIn } from '@/domain/shopForms'
import type { PondLive } from '@/pond/usePond'
import { useShopSave } from '@/shop/useShopSave'
import { Button } from '@/ui/legacy/Button'
import { Stepper } from '@/ui/legacy/Stepper'
import { Toast } from '@/ui/legacy/Toast'
import { Field, None, Note, useFlash } from './parts'
import { useDraft } from './useDraft'

const TEMP_RANGE: [number, number] = [-50, 150]
const PCT_RANGE: [number, number] = [0, 100]

export function CoolingPanel({ deviceId, live, offline }: { deviceId: string; live: PondLive; offline: boolean }) {
  const save = useShopSave(deviceId)
  const attr = live.snapshot.client.cfg_cooling?.value
  const base = coolingFrom(attr)
  const cfg = asObject(attr)
  const draft = useDraft(base?.form ?? null)
  const [toast, flash] = useFlash()

  const body = (() => {
    if (!base || !cfg) {
      // a board that sends the curve but no limits: show what is stored, change nothing
      const stored = coolingStored(attr)
      if (!stored) return <p><None /></p>
      return (
        <>
          <Note level="warn" text="บอร์ดรุ่นนี้ไม่บอกขีดปลอดภัย อัปเดตบอร์ดก่อนแก้ค่า" />
          <table className="tbl cpts">
            <thead><tr><th>อุณหภูมิน้ำ</th><th>แรงทำความเย็น</th></tr></thead>
            <tbody>
              {stored.points.map((p, i) => (
                <tr key={i}>
                  <td data-label="อุณหภูมิน้ำ">{p.tempC.toFixed(1)}°</td>
                  <td data-label="แรงทำความเย็น">{`${p.volts} V`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {stored.minOffSec !== null && <p className="when">พักคอมเพรสเซอร์หลังปิด {durationText(stored.minOffSec)}</p>}
        </>
      )
    }
    const { limits } = base
    const form = draft.form ?? base.form
    const problem = curveProblem(form, limits)
    const dirty = draft.dirty
    const setDraft = draft.edit
    const setPoint = (i: number, patch: { tempC?: number; pct?: number }) =>
      setDraft({ ...form, points: form.points.map((p, j) => (j === i ? { ...p, ...patch } : p)) })
    const last = form.points[form.points.length - 1]
    const doSave = async () => {
      const r = await save.save(SHOP_METHOD.cooling, coolingRequest(cfg, form, limits))
      if (r.ok) {
        draft.accept(form)
        flash()
      }
    }
    return (
      <>
        <table className="tbl cpts">
          <thead><tr><th>อุณหภูมิน้ำ</th><th>แรงทำความเย็น</th><th><span className="sr-only">ลบจุด</span></th></tr></thead>
          <tbody>
            {form.points.map((p, i) => (
              <tr key={i}>
                <td data-label="อุณหภูมิน้ำ">
                  <Stepper
                    label={`อุณหภูมิจุดที่ ${i + 1}`}
                    value={p.tempC}
                    text={`${p.tempC.toFixed(1)}°`}
                    onStep={(d) => setPoint(i, { tempC: stepIn(p.tempC, d, TEMP_RANGE, 0.5) })}
                    min={p.tempC <= TEMP_RANGE[0]}
                    max={p.tempC >= TEMP_RANGE[1]}
                  />
                </td>
                <td data-label="แรงทำความเย็น">
                  <Stepper
                    label={`แรงจุดที่ ${i + 1}`}
                    value={p.pct}
                    text={`${p.pct}%`}
                    onStep={(d) => setPoint(i, { pct: stepIn(p.pct, d, PCT_RANGE, 10) })}
                    min={p.pct <= PCT_RANGE[0]}
                    max={p.pct >= PCT_RANGE[1]}
                  />
                </td>
                <td>
                  {form.points.length > limits.minPoints && (
                    <Button variant="ghost" small aria-label={`ลบจุด ${i + 1}`} onClick={() => setDraft({ ...form, points: form.points.filter((_, j) => j !== i) })}>ลบจุด</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Field label="พักคอมเพรสเซอร์หลังปิด">
          <Stepper
            label="พักคอมเพรสเซอร์หลังปิด"
            value={form.minOffSec}
            text={durationText(form.minOffSec)}
            onStep={(d) => setDraft({ ...form, minOffSec: stepIn(form.minOffSec, d, limits.minOff, 60) })}
            min={form.minOffSec <= limits.minOff[0]}
            max={form.minOffSec >= limits.minOff[1]}
          />
        </Field>
        {problem && <Note level="warn" text={problem} />}
        {offline && <Note level="warn" text="ติดต่อบ่อไม่ได้ตอนนี้ บันทึกไม่ได้" />}
        {save.error && <Note level="bad" alert text={save.error} />}
        <div className="acts">
          {form.points.length < limits.maxPoints && (
            <Button
              variant="ghost"
              small
              onClick={() => setDraft({ ...form, points: [...form.points, { tempC: Math.min(TEMP_RANGE[1], last.tempC + 1), pct: last.pct }] })}
            >เพิ่มจุด</Button>
          )}
          <Button variant="primary" small disabled={!!problem || !dirty || offline} busy={save.busy} busyText="กำลังส่งถึงบอร์ด…" onClick={() => void doSave()}>บันทึก</Button>
        </div>
        {toast && <Toast>บอร์ดใช้ค่าใหม่แล้ว</Toast>}
      </>
    )
  })()

  return (
    <section className="panel" aria-label="กราฟความเย็น">
      <div className="ph2"><h2>กราฟความเย็น</h2><span className="st ok">ช่างแก้ได้</span></div>
      <div className="pbody">{body}</div>
    </section>
  )
}
