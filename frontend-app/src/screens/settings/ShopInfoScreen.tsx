import { useNavigate, useParams } from 'react-router'
import { archived } from '@/app/features'
import { DetailFrame, type FrameState } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { useOnline } from '@/app/useOnline'
import { usePond } from '@/pond/usePond'
import { usePonds } from '@/pond/usePonds'
import { useShop } from '@/settings/useShop'
import { pondName, pondTech } from '@/tb/queries'
import { Empty } from '@/ui/Feedback'
import { Icon } from '@/ui/Icon'
import { KeyValueRow, List } from '@/ui/List'

function ShopInfoBody({ deviceId, pondTitle }: { deviceId: string; pondTitle: string }) {
  const isPhone = useLayout() === 'phone'
  const phoneOnline = useOnline()
  const live = usePond(deviceId)
  const shop = useShop()
  const tech = pondTech(live.snapshot)

  const state: FrameState = live.loadFailed ? 'loadError' : live.loading ? 'loading' : !phoneOnline ? 'phoneOffline' : 'ready'
  const tel = shop.phone ? shop.phone.replace(/[^\d+]/g, '') : ''
  const extended = !archived('shopExtendedInfo')

  return (
    <DetailFrame title="ร้านที่ดูแล" subtitle={pondTitle} backTo="/settings" state={state} onRetry={live.reload}>
      <div className="st-stack">
        {extended ? (
          <>
            <section className="st-box st-shophead">
              <div className="st-shopic">
                <Icon name="shop" size={34} style="duo" tone="power" />
              </div>
              <strong className="st-shopname">{shop.name ?? 'ร้านที่ดูแล'}</strong>
              <p className="st-hint">
                {shop.since ? `ดูแลบ่อนี้ตั้งแต่ ${shop.since}` : 'ข้อมูลร้านและช่างประจำบ่อ'}
              </p>
            </section>

            <List>
              <KeyValueRow label="ช่างประจำบ่อ" value={tech.name ?? '–'} />
              <KeyValueRow label="โทร" value={shop.phone ?? '–'} numeric />
              {tech.phone && tech.phone !== shop.phone && <KeyValueRow label="เบอร์ช่าง" value={tech.phone} numeric />}
              <KeyValueRow label="เปิดร้าน" value={shop.hours ?? '–'} numeric />
              <KeyValueRow label="เรื่องอันตรายนอกเวลา" value={shop.afterHours ?? '–'} />
            </List>
          </>
        ) : (
          <section className="st-box st-shophead">
            <div className="st-shopic">
              <Icon name="shop" size={34} style="duo" tone="power" />
            </div>
            <strong className="st-shopname">{shop.name ?? 'ร้านที่ดูแล'}</strong>
            {shop.phone && <p className="st-hint">{shop.phone}</p>}
          </section>
        )}

        {tel && (
          <a className={isPhone ? 'btn btnp full' : 'btn btnp'} href={`tel:${tel}`}>
            <Icon name="phone" size={20} style="line" />
            โทรหาร้าน
          </a>
        )}
      </div>
    </DetailFrame>
  )
}

export function ShopInfoScreen() {
  const { deviceId = '' } = useParams()
  const navigate = useNavigate()
  const { ponds, loading, error, retry } = usePonds()

  if (loading || error) {
    return (
      <DetailFrame title="ร้านที่ดูแล" backTo="/settings" state={error ? 'loadError' : 'loading'} onRetry={retry}>
        <div />
      </DetailFrame>
    )
  }

  const pond = ponds.find((p) => p.id === deviceId)
  if (!pond) {
    return (
      <DetailFrame title="ร้านที่ดูแล" backTo="/settings">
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

  return <ShopInfoBody key={pond.id} deviceId={pond.id} pondTitle={pondName(pond)} />
}
