// Old-look bar and offline note of the cooling page, which keeps its old look until Task 10 rewrites it.
import { Link } from 'react-router'
import { Icon } from '@/ui/legacy/Icon'

export function DetailBar({ title, deviceId }: { title: string; deviceId: string }) {
  return (
    <header className="appbar">
      <Link className="back" to={`/pond/${deviceId}`} aria-label="กลับไปหน้าบ่อ" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
      <h1>{title}</h1>
    </header>
  )
}

export function OfflineNote() {
  return (
    <div className="note">
      <span style={{ color: 'var(--off)' }}><Icon name="wifioff" size={22} /></span>
      <span>ติดต่อบ่อไม่ได้ สั่งงานไม่ได้ตอนนี้</span>
    </div>
  )
}
