// Board sheet "หยุดปั๊มนานเท่าไร" (doc 3 6.1): one tap on a row stops the pump for that long. The page sends it.
import { clockText } from '@/domain/format'
import type { StopChoice } from '@/pond/commands'
import { Button } from '@/ui/Button'
import { OptionRow } from '@/ui/List'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/Sheet'

const MIN: Array<{ choice: Exclude<StopChoice, 'until_started'>; label: string }> = [
  { choice: 15, label: '15 นาที' },
  { choice: 30, label: '30 นาที' },
  { choice: 60, label: '1 ชั่วโมง' },
]

/** `timed`: the board can resume by itself (contract_version 2 or more); an older board only stops until started. */
export function StopSheet({ open, onClose, onChoose, timed = true, now }: {
  open: boolean
  onClose: () => void
  onChoose: (choice: StopChoice) => void
  timed?: boolean
  /** the clock the "back on at" times count from */
  now: number
}) {
  return (
    <Sheet open={open} onClose={onClose} title="หยุดปั๊มนานเท่าไร">
      <p className="shcap first">
        <Phrases text={timed ? 'ครบเวลาแล้ว ปั๊มกลับมาทำงานตามรอบเอง' : 'บอร์ดรุ่นนี้ยังตั้งเวลาเปิดกลับไม่ได้'} />
      </p>
      <div role="radiogroup" aria-label="หยุดปั๊มนานเท่าไร">
        {timed &&
          MIN.map((m) => (
            <OptionRow
              key={m.choice}
              icon="timer"
              tone="pump"
              title={m.label}
              detail={`ปั๊มกลับมาทำงานเองตอน ${clockText(now + m.choice * 60_000)}`}
              selected={false}
              onSelect={() => onChoose(m.choice)}
            />
          ))}
        <OptionRow
          icon="warn"
          tone="warn"
          title="จนกว่าจะสั่งเปิด"
          detail="ระวัง ปลาอาจขาดออกซิเจนถ้าหยุดนาน"
          selected={false}
          onSelect={() => onChoose('until_started')}
        />
      </div>
      <Button variant="quiet" className="shcancel" onClick={onClose}>ยกเลิก</Button>
    </Sheet>
  )
}
