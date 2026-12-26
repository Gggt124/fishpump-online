import { useState } from 'react'
import { DetailFrame } from '@/app/frames'
import { LOCAL_ONLY_TEXT } from '@/domain/settingsText'
import { useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/Button'
import { Note } from '@/ui/Note'
import { Sheet } from '@/ui/Sheet'
import { Stepper } from '@/ui/Stepper'
import { useToast } from '@/ui/Toast'

const MIN = 1
const MAX = 15
const STEP = 0.25

export function UnitPricePanel({ onDone, onCancel }: { onDone?: () => void; onCancel?: () => void }) {
  const { display, save } = useDisplay()
  const toast = useToast()
  const [touched, setTouched] = useState<number | null>(null)
  const price = touched ?? display.unitPrice
  const [busy, setBusy] = useState(false)
  const [localOnly, setLocalOnly] = useState(false)

  const submit = async () => {
    setBusy(true)
    const r = await save({ unitPrice: price })
    setBusy(false)
    if (r === 'ok') {
      setLocalOnly(false)
      setTouched(null)
      toast.show('บันทึกค่าไฟต่อหน่วยแล้ว', { level: 'done' })
      onDone?.()
    } else {
      setLocalOnly(true)
    }
  }

  return (
    <div className="st-stack">
      <p className="st-hint">ใช้คิดค่าไฟโดยประมาณในหน้ากราฟและหน้าไฟฟ้า ตั้งได้ตั้งแต่ 1.00 ถึง 15.00 บาท ทีละ 0.25</p>
      <Stepper
        label="ราคาต่อหน่วย"
        value={price}
        text={`${price.toFixed(2)} บาท`}
        min={MIN}
        max={MAX}
        busy={busy}
        onStep={(d) => setTouched(Math.min(MAX, Math.max(MIN, +(price + d * STEP).toFixed(2))))}
      />
      {localOnly && <Note level="warn">{LOCAL_ONLY_TEXT}</Note>}
      <div className={onCancel ? 'st-sheetft' : 'st-acts'}>
        <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" onClick={() => void submit()}>
          บันทึก
        </Button>
        {onCancel && (
          <Button variant="secondary" disabled={busy} onClick={onCancel}>
            {localOnly ? 'ปิด' : 'ยกเลิก'}
          </Button>
        )}
      </div>
    </div>
  )
}

export function UnitPriceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="ค่าไฟต่อหน่วย">
      <UnitPricePanel onDone={onClose} onCancel={onClose} />
    </Sheet>
  )
}

export function UnitPriceScreen() {
  return (
    <DetailFrame title="ค่าไฟต่อหน่วย" subtitle="ใช้คำนวณค่าไฟโดยประมาณในแอป" backTo="/settings">
      <UnitPricePanel />
    </DetailFrame>
  )
}
