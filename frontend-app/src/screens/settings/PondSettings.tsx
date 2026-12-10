// The frame of a settings screen that writes to one pond's board: the pond comes from the address (never chosen
// again on mount) and its name is in the app bar, so nobody saves to a pond they did not mean.
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { usePonds } from '@/pond/usePonds'
import { pondName } from '@/tb/queries'
import { LoadError, Splash } from '@/app/theme'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'

export function PondSettings({ title, children }: { title: string; children: (deviceId: string) => ReactNode }) {
  const { deviceId = '' } = useParams()
  const { ponds, loading, error, retry } = usePonds()
  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายชื่อบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading) return <Splash />
  const pond = ponds.find((p) => p.id === deviceId)
  return (
    <>
      <header className="appbar">
        <Link className="back" to="/settings" state={{ pondId: pond?.id }} aria-label="กลับไปตั้งค่า" style={{ color: 'inherit' }}><Icon name="chevl" size={26} /></Link>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{title}</h1>
          {pond && <small style={{ display: 'block', fontSize: '.9375rem', color: 'var(--ink2)' }}><Phrases text={pondName(pond)} /></small>}
        </div>
      </header>
      {pond ? (
        children(pond.id)
      ) : (
        <main className="body" style={{ flex: 1 }}>
          <div className="empty" role="alert">
            <h2>ไม่พบบ่อนี้ในบัญชี</h2>
            <p>เปิดตั้งค่าจากหน้าตั้งค่า แล้วเลือกบ่อที่ต้องการ</p>
            <Link className="btn pri" to="/settings" style={{ textDecoration: 'none', width: 'auto' }}>กลับไปตั้งค่า</Link>
          </div>
        </main>
      )}
      <BottomNav current="settings" />
    </>
  )
}
