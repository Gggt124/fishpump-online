import { Navigate } from 'react-router'
import { choosePond, lastPond, usePonds } from '@/pond/usePonds'
import { useSession } from '@/app/session'
import { LoadError, Splash } from '@/app/theme'
import { Button } from '@/ui/legacy/Button'

/** /pond: open the pond in danger, else the last one chosen, else the first by name. */
export function PondIndex() {
  const { ponds, loading, settled, error, retry } = usePonds()
  const { signOut } = useSession()
  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายการบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading || !settled) return <Splash />
  const pick = choosePond(ponds, lastPond())
  if (pick) return <Navigate to={`/pond/${pick.id}`} replace />
  return (
    <main className="body" style={{ flex: 1 }}>
      <div className="empty">
        <h2>ยังไม่มีบ่อในบัญชีนี้ ติดต่อผู้ติดตั้ง</h2>
        <p>เมื่อผู้ติดตั้งผูกบ่อกับบัญชีของคุณแล้ว บ่อจะขึ้นที่นี่เอง</p>
        <Button variant="secondary" onClick={signOut}>ออกจากระบบ</Button>
      </div>
    </main>
  )
}
