// Old pond-page parts that the alerts screen still uses.
import { Icon } from '@/ui/legacy/Icon'

/** The two things to do about a locked pump (board ข2, ค4). */
export function UnlockSteps() {
  return (
    <ol className="steps">
      <li><span className="n">1</span><span>ตรวจว่ามีน้ำในบ่อพัก และท่อหรือกรองไม่อุดตัน</span></li>
      <li><span className="n">2</span><span>แก้แล้วกดปุ่มด้านล่าง บอร์ดจะเปิดปั๊มแล้วเช็กว่าน้ำไหล</span></li>
    </ol>
  )
}

export function CallButton({ phone }: { phone: string }) {
  return (
    <a className="btn sec" href={`tel:${phone.replace(/[^\d+]/g, '')}`} style={{ textDecoration: 'none' }}>
      <Icon name="phone" size={20} />
      โทรหาช่าง
    </a>
  )
}
