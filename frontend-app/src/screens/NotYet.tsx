import { useSession } from '@/session'
import { BottomNav, type NavTab } from '@/ui/BottomNav'
import { Button } from '@/ui/Button'

/** Tabs whose screens come in plan 3b. Settings already has the sign-out button. */
export function NotYet({ tab, title }: { tab: NavTab; title: string }) {
  const { signOut } = useSession()
  return (
    <>
      <header className="appbar"><h1>{title}</h1></header>
      <main className="body" style={{ flex: 1 }}>
        <div className="empty">
          <h2>ส่วนนี้ยังไม่เปิดใช้ในรุ่นนี้</h2>
          <p>ตอนนี้ดูค่าของบ่อและสั่งปั๊มได้ที่หน้าบ่อ</p>
          {tab === 'settings' && (
            <Button variant="secondary" onClick={signOut}>ออกจากระบบ</Button>
          )}
        </div>
      </main>
      <BottomNav current={tab} />
    </>
  )
}
