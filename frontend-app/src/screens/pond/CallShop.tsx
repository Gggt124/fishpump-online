import { useLayout } from '@/app/layout'
import { telOf } from '@/app/shells/customerChrome'
import { Icon } from '@/ui/Icon'

/** "โทรหาร้าน": a tel: link to the shop that looks after the pond. With no phone it is not there at all (never an empty tel:). */
export function CallShop({ phone, label = 'โทรหาร้าน' }: { phone: string | null; label?: string }) {
  const full = useLayout() === 'phone'
  const tel = phone ? telOf(phone) : ''
  if (!tel) return null
  return (
    <a className={full ? 'btn btns full' : 'btn btns'} href={`tel:${tel}`}>
      <Icon name="phone" size={20} />
      {label}
    </a>
  )
}
