import { Link } from 'react-router'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'

/** Pond name (tap to switch ponds) and the bell with the count of alerts nobody has acknowledged. */
export function PondHeader({ name, count, badge, onSwitch }: { name: string; count: number; badge: number; onSwitch: () => void }) {
  return (
    <header className="top">
      <button type="button" className="nm" onClick={onSwitch} aria-label={`${name} มี ${count} บ่อในบัญชี แตะเพื่อเลือกบ่อ`}>
        <b><span><Phrases text={name} /></span> <span style={{ color: 'var(--ink2)' }}><Icon name="chevd" size={22} /></span></b>
        <small>{`มี ${count} บ่อในบัญชี`}</small>
      </button>
      <Link className="ibtn" to="/alerts" aria-label={badge ? `แจ้งเตือน ${badge} เรื่องที่ยังไม่รับทราบ` : 'แจ้งเตือน'} style={{ color: 'inherit' }}>
        <Icon name="bell" />
        {badge > 0 && <span className="badge">{badge}</span>}
      </Link>
    </header>
  )
}
