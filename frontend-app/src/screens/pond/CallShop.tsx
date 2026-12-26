import { Link } from 'react-router'
import { useLayout } from '@/app/layout'
import { Icon } from '@/ui/Icon'

/** "ติดต่อเลย": a link to the shop contact channels page (/settings/contact). */
export function CallShop({
  label = 'ติดต่อเลย',
  variant = 'secondary',
  full,
}: {
  label?: string
  variant?: 'primary' | 'secondary'
  full?: boolean
}) {
  const isPhone = useLayout() === 'phone'
  const wide = full ?? isPhone
  const btn = variant === 'primary' ? 'btnp' : 'btns'
  return (
    <Link className={wide ? `btn ${btn} full` : `btn ${btn}`} to="/settings/contact">
      <Icon name="phone" size={20} style={variant === 'primary' ? 'duo' : 'line'} />
      {label}
    </Link>
  )
}
