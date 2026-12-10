import type { Level } from '@/domain/pond'
import { Icon, type IconName } from './Icon'
import { Phrases } from '@/ui/Phrases'

const LOOK: Record<Level, { circ: string; icon: IconName; hero: string }> = {
  ok: { circ: 'bg-ok', icon: 'shield', hero: 'hero' },
  warn: { circ: 'bg-warn', icon: 'alert', hero: 'hero' },
  bad: { circ: 'bg-bad', icon: 'alert', hero: 'hero bad' },
  off: { circ: 'bg-off', icon: 'wifioff', hero: 'hero off' },
}

/** The pond's one-line state under the water picture (board ข1, ข3). */
export function StatusHero({ level, title, detail }: { level: Level; title: string; detail: string }) {
  const l = LOOK[level]
  return (
    <div className={l.hero} role="status">
      <span className={`circ c56 ${l.circ}`}><Icon name={l.icon} size={30} /></span>
      <div>
        <h1><Phrases text={title} /></h1>
        <p><Phrases text={detail} /></p>
      </div>
    </div>
  )
}
