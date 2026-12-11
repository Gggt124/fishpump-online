// Doc 3 6.7: the price of one kWh, which the power page and the power graph use for the bill estimate.
import { useState } from 'react'
import { LOCAL_ONLY_TEXT } from '@/domain/settingsText'
import { useDisplay } from '@/settings/useDisplay'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Stepper } from '@/ui/Stepper'
import { useToast } from '@/ui/Toast'

const MIN = 1
const MAX = 15
const STEP = 0.5

function Body({ onClose }: { onClose: () => void }) {
  const { display, save } = useDisplay()
  const toast = useToast()
  // follows the saved price (it may still be loading) until the user touches the stepper
  const [touched, setTouched] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const price = touched ?? display.unitPrice

  const press = async () => {
    setBusy(true)
    const r = await save({ unitPrice: price })
    setBusy(false)
    if (r === 'ok') onClose()
    // only this phone has it: the sheet stays so the user can try again, and the page does not call it saved
    else toast.show(LOCAL_ONLY_TEXT, { level: 'bad' })
  }

  return (
    <>
      <p className="pcap">ใช้คิดค่าไฟโดยประมาณ ดูได้ในหน้ากราฟ</p>
      <div className="flex justify-center">
        <Stepper
          label="ราคาต่อหน่วย"
          value={price}
          text={`${price.toFixed(1)} บาท`}
          min={MIN}
          max={MAX}
          busy={busy}
          onStep={(d) => setTouched(Math.min(MAX, Math.max(MIN, price + d * STEP)))}
        />
      </div>
      <Button variant="primary" busy={busy} busyText="กำลังบันทึก…" onClick={() => void press()}>บันทึก</Button>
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
