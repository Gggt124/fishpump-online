import { useState } from 'react'
import { DetailFrame } from '@/app/frames'
import { LOCAL_ONLY_TEXT } from '@/domain/settingsText'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import type { Display, TextSize, ThemeChoice } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { Card } from '@/ui/Card'
import { List, ListRow } from '@/ui/List'
import { NavStylePicker } from '@/ui/NavStylePicker'
import { Note } from '@/ui/Note'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/Segmented'
import { StatusHero } from '@/ui/StatusHero'
import { Switch } from '@/ui/Switch'

const THEME_OPTIONS: Array<{ value: ThemeChoice; text: string }> = [
  { value: 'light', text: 'สว่าง' },
  { value: 'dark', text: 'มืด' },
  { value: 'system', text: 'ตามมือถือ' },
]

const SIZE_OPTIONS: Array<{ value: TextSize; text: string }> = [
  { value: 'normal', text: 'ปกติ' },
  { value: 'large', text: 'ใหญ่' },
  { value: 'xlarge', text: 'ใหญ่มาก' },
]

function Sample({ deviceId }: { deviceId: string }) {
  const { view, loading } = usePond(deviceId)
  if (loading) return null
  return <StatusHero level={view.level} title={view.title} detail={view.detail} />
}

export function DisplayScreen({ backTo = '/settings' }: { backTo?: string }) {
  const { display, save } = useDisplay()
  const { pond } = useCurrentPond()
  const [localOnly, setLocalOnly] = useState(false)

  const change = async (patch: Partial<Display>) => setLocalOnly((await save(patch)) === 'local_only')

  return (
    <DetailFrame title="หน้าตาแอป" backTo={backTo}>
      <div className="st-stack">
        <div className="st-fld">
          <span className="st-flb">ธีม</span>
          <Segmented label="ธีม" value={display.theme} options={THEME_OPTIONS} onChange={(theme) => void change({ theme })} />
          <p className="st-hint">
            <Phrases text="มีผลกับแอปหลังเข้าสู่ระบบ หน้าเข้าสู่ระบบสลับธีมแยกได้" />
          </p>
        </div>

        <div className="st-fld">
          <span className="st-flb">รูปแบบเมนูมือถือ</span>
          <NavStylePicker value={display.navStyle} onChange={(navStyle) => void change({ navStyle })} />
          <p className="st-hint">
            <Phrases text="มีผลเมื่อเปิดบนมือถือเท่านั้น · เปลี่ยนแล้วเห็นผลทันที" />
          </p>
        </div>

        <div className="st-fld">
          <span className="st-flb">ขนาดตัวอักษร</span>
          <Segmented
            label="ขนาดตัวอักษร"
            value={display.textSize}
            options={SIZE_OPTIONS}
            onChange={(textSize) => void change({ textSize })}
          />
          <Card>
            <div className="st-stack">
              <span className="st-flb">ตัวอย่างขนาดตัวอักษร</span>
              {pond && <Sample key={pond.id} deviceId={pond.id} />}
            </div>
          </Card>
        </div>

        <List>
          <ListRow
            icon="palette"
            tone="blue"
            title="ให้ภาพขยับ"
            detail="ปิดได้ถ้าเวียนหัว หรืออยากประหยัดแบตเตอรี่"
            trailing={<Switch label="ให้ภาพขยับ" checked={display.motion} onChange={(motion) => void change({ motion })} />}
          />
          <ListRow
            icon="vibe"
            tone="pump"
            title="สั่นเมื่อกดปุ่มสำคัญ"
            detail="เช่น หยุดปั๊ม หรือปลดล็อกปั๊ม"
            trailing={<Switch label="สั่นเมื่อกดปุ่มสำคัญ" checked={display.vibrate} onChange={(vibrate) => void change({ vibrate })} />}
          />
        </List>

        {localOnly && <Note level="warn">{LOCAL_ONLY_TEXT}</Note>}
      </div>
    </DetailFrame>
  )
}
