// Board ข7: choose a pond. Ponds that need attention come first.
import { Link } from 'react-router'
import type { Level } from '@/domain/pond'
import { rememberPond, sortedPonds, type PondItem } from '@/pond/usePonds'
import { pondName } from '@/tb/queries'
import { Phrases } from '@/ui/Phrases'
import { Icon, type IconName } from '@/ui/legacy/Icon'
import { Sheet } from '@/ui/legacy/Sheet'

const LOOK: Record<Level, { circ: string; icon: IconName }> = {
  ok: { circ: 'bg-ok', icon: 'shield' },
  warn: { circ: 'bg-warn', icon: 'alert' },
  bad: { circ: 'bg-bad', icon: 'alert' },
  off: { circ: 'bg-off', icon: 'wifioff' },
}

function summary(p: PondItem): string {
  const v = p.view
  if (!v) return p.failed ? 'โหลดสถานะไม่สำเร็จ' : 'กำลังโหลด…'
  const parts = [v.level === 'ok' || v.level === 'off' ? v.title : v.detail ? `${v.title}: ${v.detail}` : v.title]
  if (v.level !== 'off' && v.temp.value !== null) parts.push(`${v.temp.value.toFixed(1)}°`)
  if (v.level !== 'off' && v.ph.value !== null) parts.push(`pH ${v.ph.value.toFixed(1)}`)
  return parts.join(' · ')
}

interface SwitchProps {
  open: boolean
  onClose: () => void
  ponds: PondItem[]
  current: string
  /** where a row goes; the pond page by default. Another screen stays where it is. */
  to?: (id: string) => string
  /** called instead of remembering the pond here, when the screen keeps its own choice */
  onPick?: (id: string) => void
}

export function PondSwitch({ open, onClose, ponds, current, to, onPick }: SwitchProps) {
  return (
    <Sheet open={open} onClose={onClose} labelledBy="sw-t">
      <div className="shh" style={{ display: 'flex', alignItems: 'center' }}>
        <h3 id="sw-t" style={{ flex: 1, fontSize: '1.375rem', margin: 0 }}>เลือกบ่อ</h3>
        <button className="back" type="button" aria-label="ปิด" onClick={onClose}><Icon name="x" /></button>
      </div>
      <div className="list">
        {sortedPonds(ponds).map((p) => {
          const look = p.view ? LOOK[p.view.level] : { circ: 'bg-s2', icon: 'drop' as IconName }
          const here = p.id === current
          const tone = p.view?.level === 'warn' ? { color: 'var(--warn)', fontWeight: 600 } : p.view?.level === 'bad' ? { color: 'var(--bad)', fontWeight: 600 } : undefined
          return (
            <Link
              key={p.id}
              className="row"
              to={to ? to(p.id) : `/pond/${p.id}`}
              aria-current={here ? 'true' : undefined}
              style={{ color: 'inherit', textDecoration: 'none' }}
              onClick={() => {
                if (onPick) onPick(p.id)
                else rememberPond(p.id)
                onClose()
              }}
            >
              <span className={`circ c48 ${look.circ}`}><Icon name={look.icon} size={26} /></span>
              <span className="rt">
                <b style={{ fontSize: '1.125rem' }}><Phrases text={pondName(p)} /></b>
                <small style={tone}>{summary(p)}</small>
              </span>
              {here ? <span style={{ color: 'var(--brand)' }}><Icon name="check" /></span> : <span style={{ color: 'var(--ink3)' }}><Icon name="chevr" /></span>}
            </Link>
          )
        })}
      </div>
      <p className="when">บ่อที่มีเรื่องต้องดูจะขึ้นป้ายสีและเรียงไว้บนสุด ถ้าบ่อไหนมีเรื่องอันตราย แอปพาไปบ่อนั้นทันทีที่เปิด</p>
    </Sheet>
  )
}
