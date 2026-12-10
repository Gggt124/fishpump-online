// A device tile on the pond page. Pastel pad = device type; colour of the
// state line = status (spec 8).
import type { TileView } from '@/domain/tiles'
import { Icon, type IconName } from './Icon'
import { Phrases } from '@/ui/Phrases'
import { useMotionAllowed } from '@/settings/useDisplay'

export type TileKind = 'pump' | 'cool' | 'filter' | 'guard'

const KIND: Record<TileKind, { name: string; icon: IconName; pad: string }> = {
  pump: { name: 'ปั๊มน้ำ', icon: 'fan', pad: 'pump' },
  cool: { name: 'ความเย็น', icon: 'snow', pad: 'cool' },
  filter: { name: 'ล้างกรอง', icon: 'filter', pad: 'filt' },
  guard: { name: 'กันปั๊มเดินแห้ง', icon: 'guard', pad: 'grd' },
}

const LEVEL_CLASS: Record<TileView['level'], string> = { ok: '', idle: 'idle', warn: 'warn', bad: 'bad', off: 'stale' }

const HINT: Record<NonNullable<TileView['action']>, string> = {
  stop: 'แตะเพื่อหยุด',
  start: 'แตะเพื่อเปิด',
  open: 'แตะเพื่อดูรายละเอียด',
}

export function Tile({ kind, view, onPress, disabled }: {
  kind: TileKind
  view: TileView
  onPress?: () => void
  disabled?: boolean
}) {
  const reduced = !useMotionAllowed()
  const k = KIND[kind]
  const ripple = kind === 'pump' && view.level === 'ok' && !view.stale && !reduced
  const className = ['tile', k.pad, LEVEL_CLASS[view.level]].filter(Boolean).join(' ')
  const inner = (
    <>
      <span className="tt">
        <span className={ripple ? 'ti rp' : 'ti'}>
          <Icon name={k.icon} />
        </span>
        {kind === 'pump' && (view.level === 'ok' || view.level === 'idle') && (
          <span className={view.level === 'ok' ? 'sw' : 'sw no'} aria-hidden="true" />
        )}
        {kind === 'pump' && view.level === 'bad' && (
          <span className="lock" style={{ color: 'var(--bad)' }} aria-hidden="true">
            <Icon name="lock" size={18} />
          </span>
        )}
      </span>
      <b>{k.name}</b>
      <span className="ts"><span><Phrases text={view.state} /></span></span>
      {view.sub && <span className="sub"><Phrases text={view.sub} /></span>}
    </>
  )
  const canPress = !disabled && view.action !== null && onPress
  if (!canPress) {
    return (
      <div className={className} aria-disabled={disabled || view.action === null ? 'true' : undefined}>
        {inner}
      </div>
    )
  }
  const label = [k.name, view.state, view.sub, HINT[view.action!]].filter(Boolean).join(' ')
  return (
    <button type="button" className={className} aria-label={label} onClick={onPress}>
      {inner}
    </button>
  )
}
