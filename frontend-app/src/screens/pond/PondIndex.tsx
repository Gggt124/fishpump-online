import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { PageFrame } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useSession } from '@/app/session'
import { telOf } from '@/app/shells/customerChrome'
import { choosePond, lastPond, usePonds } from '@/pond/usePonds'
import { useShopContact } from '@/pond/useShopPhone'
import { Button } from '@/ui/Button'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List } from '@/ui/List'

const MULTI_POND_WAIT_MS = 2_000

/** /pond: open the pond in danger, else the last one chosen, else the first by name; doc 3 5 "ยังไม่มีบ่อ" when there is none. */
export function PondIndex() {
  const { ponds, loading, settled, error, retry } = usePonds()
  const [waited, setWaited] = useState(false)

  useEffect(() => {
    if (loading || settled || ponds.length <= 1) return
    const id = window.setTimeout(() => setWaited(true), MULTI_POND_WAIT_MS)
    return () => window.clearTimeout(id)
  }, [loading, settled, ponds.length])

  if (error) return <PageFrame title="บ่อ" state="loadError" onRetry={retry}>{null}</PageFrame>
  if (loading) return <PageFrame title="บ่อ" state="loading">{null}</PageFrame>
  if (ponds.length === 1) return <Navigate to={`/pond/${ponds[0].id}`} replace />
  if (!settled && !waited) return <PageFrame title="บ่อ" state="loading">{null}</PageFrame>
  const pick = choosePond(ponds, lastPond())
  if (pick) return <Navigate to={`/pond/${pick.id}`} replace />
  return <NoPond onRetry={retry} />
}

function NoPond({ onRetry }: { onRetry: () => void }) {
  const { user, signOut } = useSession()
  const shop = useShopContact()
  const phone = useLayout() === 'phone'
  const shopName = shop.name ?? 'ร้าน'
  return (
    <PageFrame title="บ่อ" actions={<Button variant="link" icon="logout" onClick={signOut}>ออกจากระบบ</Button>}>
      <div className="mx-auto flex max-w-[30rem] flex-col gap-4">
        <Empty icon="pond" tone="blue" title="ยังไม่มีบ่อในบัญชีนี้" detail="ร้านที่ติดตั้งจะเพิ่มบ่อให้ พอเพิ่มแล้ว บ่อจะขึ้นที่นี่เอง ไม่ต้องทำอะไร" />
        <List>
          <KeyValueRow label="บัญชี" value={user?.email ?? '—'} numeric />
          <KeyValueRow label="ร้านที่ติดตั้ง" value={shop.name ?? '—'} />
        </List>
        <div className="flex flex-col gap-3">
          {shop.phone && (
            <a className={phone ? 'btn btnp full' : 'btn btnp'} href={`tel:${telOf(shop.phone)}`}>
              <Icon name="phone" size={20} style="duo" />
              {`โทรหา${shopName}`}
            </a>
          )}
          <Button variant="secondary" icon="restart" onClick={onRetry}>ดูอีกครั้ง</Button>
        </div>
      </div>
    </PageFrame>
  )
}
