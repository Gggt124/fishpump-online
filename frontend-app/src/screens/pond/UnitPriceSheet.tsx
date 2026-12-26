// Doc 3 6.7: the price of one kWh, which the power page and the power graph use for the bill estimate.
import { useState } from 'react'
import { LOCAL_ONLY_TEXT } from '@/domain/settingsText'
import { useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Stepper } from '@/ui/Stepper'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'

const MIN = 1
const MAX = 15
const STEP = 0.5

function Body({ onClose }: { onClose: () => void }) {
  const { display, save } = useDisplay()
  // follows the saved price (it may still be loading) until the user touches the stepper
  const [touched, setTouched] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [localOnly, setLocalOnly] = useState(false)
  const price = touched ?? display.unitPrice

  const press = async () => {
    setBusy(true)
    const r = await save({ unitPrice: price })
    setBusy(false)
    if (r === 'ok') onClose()
    // this phone already uses the new price (the card behind shows it); the account does not have it yet, so the sheet says so and offers a retry
    else setLocalOnly(true)
  }

  return (
    <>
      <p className="pcap">ใช้คิดค่าไฟโดยประมาณ ดูได้ในหน้ากราฟ</p>
      <div className="flex justify-center">
        <Stepper
          label="ราคาต่อหน่วย"
          value={price}
          text={`${price.toFixed(2)} บาท`}
          min={MIN}
          max={MAX}
          busy={busy}
          onStep={(d) => setTouched(Math.min(MAX, Math.max(MIN, price + d * STEP)))}
        />
      </div>
      <span className="pcap"><Phrases text="ตั้งได้ 1.00–15.00 บาท ทีละ 0.5" /></span>
      {localOnly && <Note level="warn">{LOCAL_ONLY_TEXT}</Note>}
      <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" onClick={() => void press()}>{localOnly ? 'ลองบันทึกอีกครั้ง' : 'บันทึก'}</Button>
      <Button variant="secondary" disabled={busy} onClick={onClose}>ยกเลิก</Button>
    </>
  )
}

export function UnitPriceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="ค่าไฟต่อหน่วย">
      <Body onClose={onClose} />
    </Sheet>
  )
}
