import { useNavigate, useParams } from 'react-router'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useOnline } from '@/app/useOnline'
import type { TelegramState } from '@/notify/client'
import { usePondPeople } from '@/notify/useNotify'
import { usePonds } from '@/pond/usePonds'
import { useShop } from '@/settings/useShop'
import { pondName } from '@/tb/queries'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { List, ListRow } from '@/ui/List'
import { Note } from '@/ui/Note'

const ROLE_LABEL: Record<string, string> = {
  customer: 'เจ้าของบ่อ',
  family: 'คนในบ้าน',
  owner: 'เจ้าของร้าน',
  technician: 'ช่าง',
}

const TG_LABEL: Record<TelegramState, string> = {
  linked: 'เชื่อม Telegram แล้ว',
  broken: 'Telegram ส่งไม่ได้',
  none: 'ยังไม่เชื่อม Telegram',
}

function PeopleBody({ deviceId, pondTitle }: { deviceId: string; pondTitle: string }) {
  const isPhone = useLayout() === 'phone'
  const phoneOnline = useOnline()
  const shop = useShop()
  const { people, isLoading, isError, unavailable, refetch } = usePondPeople(deviceId)

  const state: FrameState = !phoneOnline ? 'phoneOffline' : isLoading ? 'loading' : 'ready'
  const tel = shop.phone ? shop.phone.replace(/[^\d+]/g, '') : ''
  const shopBtn = shop.name ? `โทรหา${shop.name}` : 'โทรหาร้าน'

  return (
    <DetailFrame title="คนที่ดูบ่อนี้ได้" subtitle={pondTitle} backTo="/settings" state={state} onRetry={() => void refetch()}>
      <div className="st-stack">
        {unavailable || isError ? (
          <Note level="warn">ตั้งค่าแจ้งเตือนไม่ได้ตอนนี้ ลองใหม่ภายหลัง</Note>
        ) : people.length === 0 ? (
          <Note level="info">ยังไม่มีรายชื่อผู้ใช้งานสำหรับบ่อนี้</Note>
        ) : (
          <List>
            {people.map((p) => {
              const role = ROLE_LABEL[p.role] ?? p.role
              const tg = TG_LABEL[p.telegram] ?? TG_LABEL.none
              const isShop = p.role === 'owner' || p.role === 'technician'
              return (
                <ListRow
                  key={p.id}
                  icon="user"
                  tone={isShop ? 'power' : 'blue'}
                  title={p.name}
                  detail={`${role} · ${tg}`}
                />
              )
            })}
          </List>
        )}

        <Note level="info">อยากเพิ่มคนในบ้านหรือเอาใครออก ให้ร้านที่ดูแลจัดการให้ แต่ละคนตั้งการแจ้งเตือนของตัวเองได้</Note>

        {tel && (
          <a className={isPhone ? 'btn btns full' : 'btn btns'} href={`tel:${tel}`}>
            <Icon name="phone" size={20} style="line" />
            {shopBtn}
          </a>
        )}
      </div>
    </DetailFrame>
  )
}

export function PeopleScreen() {
  const { deviceId = '' } = useParams()
  const navigate = useNavigate()
  const { ponds, loading, error, retry } = usePonds()

  if (loading || error) {
    return (
      <DetailFrame title="คนที่ดูบ่อนี้ได้" backTo="/settings" state={error ? 'loadError' : 'loading'} onRetry={retry}>
        <div />
      </DetailFrame>
    )
  }

  const pond = ponds.find((p) => p.id === deviceId)
  if (!pond) {
    return (
      <DetailFrame title="คนที่ดูบ่อนี้ได้" backTo="/settings">
        <Empty
          icon="pond"
          tone="idle"
          title="ไม่พบบ่อนี้ในบัญชี"
          detail="เปิดตั้งค่าจากหน้าตั้งค่า แล้วเลือกบ่อที่ต้องการ"
          action={{ label: 'กลับไปตั้งค่า', onClick: () => navigate('/settings') }}
        />
      </DetailFrame>
    )
  }

  return <PeopleBody key={pond.id} deviceId={pond.id} pondTitle={pondName(pond)} />
}
