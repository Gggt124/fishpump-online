// The price of one kWh, used to estimate the power bill on the graph screen.
import { useState } from 'react'
import { LOCAL_ONLY_TEXT } from '@/domain/settingsText'
import { useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/legacy/Sheet'
import { Stepper } from '@/ui/legacy/Stepper'

const MIN = 1
const MAX = 15
const STEP = 0.25

function Body({ onClose }: { onClose: () => void }) {
  const { display, save } = useDisplay()
  // follows the saved price (it may still be loading) until the user touches the stepper
  const [touched, setTouched] = useState<number | null>(null)
  const price = touched ?? display.unitPrice
  const [busy, setBusy] = useState(false)
  const [localOnly, setLocalOnly] = useState(false)

  const press = async () => {
    setBusy(true)
    const r = await save({ unitPrice: price })
    setBusy(false)
    if (r === 'ok') onClose()
    else setLocalOnly(true)
  }

  return (
    <>
      <div className="ahead">
        <span className="circ c48 bg-s2"><Icon name="zap" size={26} /></span>
        <div>
          <h3 id="price-t">ค่าไฟต่อหน่วย</h3>
          <p>ใช้คิดค่าไฟโดยประมาณ ดูในหน้ากราฟ</p>
        </div>
      </div>
      <div className="fld">
        <Stepper
          label="ราคาต่อหน่วย"
          value={price}
          text={`${price.toFixed(2)} บาท`}
          min={price <= MIN}
          max={price >= MAX}
          onStep={(d) => setTouched(Math.min(MAX, Math.max(MIN, price + d * STEP)))}
        />
        <span className="hint">ตั้งได้ตั้งแต่ 1.00 ถึง 15.00 บาท ทีละ 0.25</span>
      </div>
      {localOnly && <div className="note warn" role="alert"><Icon name="alert" size={22} /><span><Phrases text={LOCAL_ONLY_TEXT} /></span></div>}
      <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" onClick={press}>บันทึก</Button>
      <Button variant="secondary" disabled={busy} onClick={onClose}>{localOnly ? 'ปิด' : 'ยกเลิก'}</Button>
    </>
  )
}

export function UnitPriceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} labelledBy="price-t">
      <Body onClose={onClose} />
    </Sheet>
  )
}
