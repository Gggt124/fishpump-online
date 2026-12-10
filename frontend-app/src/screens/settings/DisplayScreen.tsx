// Board ง6: theme, text size, motion and vibration. Every choice saves at once.
import { useState } from 'react'
import { Link } from 'react-router'
import { LOCAL_ONLY_TEXT } from '@/domain/settingsText'
import { useCurrentPond } from '@/pond/useCurrentPond'
import { usePond } from '@/pond/usePond'
import type { Display } from '@/settings/display'
import { useDisplay } from '@/settings/useDisplay'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { Segmented } from '@/ui/legacy/Segmented'
import { StatusHero } from '@/ui/legacy/StatusHero'
import { Switch } from '@/ui/legacy/Switch'

/** The text size sample: the real status line of this pond. */
function Sample({ deviceId }: { deviceId: string }) {
  const { view, loading } = usePond(deviceId)
  if (loading) return null
  return <StatusHero level={view.level} title={view.title} detail={view.detail} />
}

export function DisplayScreen() {
  const { display, save } = useDisplay()
  const { pond } = useCurrentPond()
  const [localOnly, setLocalOnly] = useState(false)

  const change = async (patch: Partial<Display>) => setLocalOnly((await save(patch)) === 'local_only')

  return (
    <>
      <header className="appbar">
        <Link className="back" to="/settings" aria-label="กลับไปตั้งค่า" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
        <h1>การแสดงผล</h1>
      </header>
      <main className="body" style={{ gap: 20 }}>
        <section className="fld">
          <span className="lb">ธีม</span>
          <Segmented
            label="ธีม"
            value={display.theme}
            options={[{ value: 'light', text: 'สว่าง' }, { value: 'dark', text: 'มืด' }, { value: 'system', text: 'ตามมือถือ' }]}
            onChange={(theme) => change({ theme })}
          />
          <span className="hint"><Phrases text="มีผลเฉพาะในแอป หน้าเข้าสู่ระบบใช้หน้าตาเดียวเสมอ" /></span>
        </section>
        <section className="fld">
          <span className="lb">ขนาดตัวอักษร</span>
          <Segmented
            label="ขนาดตัวอักษร"
            value={display.textSize}
            options={[{ value: 'normal', text: 'ปกติ' }, { value: 'large', text: 'ใหญ่' }, { value: 'xlarge', text: 'ใหญ่มาก' }]}
            onChange={(textSize) => change({ textSize })}
          />
          <div className="card preview" style={{ marginTop: 4 }}>
            <span className="when">ตัวอย่าง</span>
            {pond && <Sample key={pond.id} deviceId={pond.id} />}
          </div>
        </section>
        <div className="list">
          <div className="row">
            <span className="rt"><b><Phrases text="ให้ภาพขยับ" /></b><small><Phrases text="ปิดได้ถ้าเวียนหัว หรืออยากประหยัดแบตเตอรี่" /></small></span>
            <Switch label="ให้ภาพขยับ" checked={display.motion} onChange={(motion) => change({ motion })} />
          </div>
          <div className="row">
            <span className="rt"><b><Phrases text="สั่นเมื่อกดปุ่มสำคัญ" /></b><small><Phrases text="เช่น หยุดปั๊ม หรือปลดล็อกปั๊ม" /></small></span>
            <Switch label="สั่นเมื่อกดปุ่มสำคัญ" checked={display.vibrate} onChange={(vibrate) => change({ vibrate })} />
          </div>
        </div>
        {localOnly && <div className="note warn" role="alert"><Icon name="alert" size={22} /><span><Phrases text={LOCAL_ONLY_TEXT} /></span></div>}
      </main>
      <BottomNav current="settings" />
    </>
  )
}
