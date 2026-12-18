import { DetailFrame } from '@/app/frames'
import { useLayout } from '@/app/layout'
import { telOf } from '@/app/shells/customerChrome'
import { useOnline } from '@/app/useOnline'
import { useShop } from '@/settings/useShop'
import { Icon } from '@/ui/Icon'
import { List, ListRow } from '@/ui/List'

/** A page or handle becomes a Facebook link; a full URL is kept as typed. */
function facebookHref(v: string): string {
  const s = v.trim()
  if (/^https?:\/\//i.test(s)) return s
  if (/^(www\.)?facebook\.com\//i.test(s)) return `https://${s}`
  return `https://www.facebook.com/${encodeURIComponent(s.replace(/^@/, ''))}`
}

/** A LINE ID becomes a LINE add-friend link; a full URL is kept as typed. */
function lineHref(v: string): string {
  const s = v.trim()
  if (/^https?:\/\//i.test(s)) return s
  if (/^line\.me\//i.test(s)) return `https://${s}`
  const id = s.startsWith('@') || s.startsWith('~') ? s : `~${s}`
  return `https://line.me/R/ti/p/${encodeURIComponent(id).replace(/%40/g, '@').replace(/%7E/g, '~')}`
}

/** `/settings/contact`: the one contact page for the whole account (same for every pond). */
export function ShopInfoScreen() {
  const isPhone = useLayout() === 'phone'
  const online = useOnline()
  const shop = useShop()
  const tel = shop.phone ? telOf(shop.phone) : ''
  const hasChannels = !!(shop.phone || shop.facebook || shop.line)

  return (
    <DetailFrame title="ช่องทางติดต่อ" backTo="/settings" state={online ? 'ready' : 'phoneOffline'}>
      <div className="st-stack">
        <section className="st-box st-shophead">
          <div className="st-shopic">
            <Icon name="shop" size={34} style="duo" tone="power" />
          </div>
          <strong className="st-shopname">{shop.name ?? 'ร้านค้า'}</strong>
        </section>

        {shop.contact && (
          <section className="st-box" aria-label="ข้อความจากร้าน">
            <p className="st-contact">{shop.contact}</p>
          </section>
        )}

        {hasChannels && (
          <List>
            {shop.phone && <ListRow icon="phone" tone="power" title="โทร" detail={shop.phone} href={`tel:${tel}`} wrap />}
            {shop.facebook && (
              <ListRow
                icon="link"
                tone="blue"
                title="Facebook"
                detail={shop.facebook}
                href={facebookHref(shop.facebook)}
                external
                trailing="chevron"
                wrap
              />
            )}
            {shop.line && (
              <ListRow
                icon="link"
                tone="blue"
                title="Line"
                detail={shop.line}
                href={lineHref(shop.line)}
                external
                trailing="chevron"
                wrap
              />
            )}
          </List>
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
