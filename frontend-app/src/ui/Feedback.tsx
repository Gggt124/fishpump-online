import type { CSSProperties } from 'react'
import { Button } from './Button'
import { Icon, type IconName, type Tone } from './Icon'
import { Phrases } from './Phrases'

const rem = (n: number | string): string => (typeof n === 'number' ? `${n / 16}rem` : n)

/** Doc 2 5.9: centred in its box. */
export function Empty({ icon, tone, title, detail, action }: {
  icon: IconName
  tone: Tone
  title: string
  detail?: string
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="empty" role="status">
      <Icon name={icon} size={34} style="duo" tone={tone} />
      <b><Phrases text={title} /></b>
      {detail && <span><Phrases text={detail} /></span>}
      {action && (
        <Button variant="secondary" full={false} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}

/** Doc 2 5.9: the same shape as the real thing. Numbers are px (made rem), strings are used as they are. */
export function Skeleton({ w, h, r }: { w: number | string; h: number | string; r?: number }) {
  const style: CSSProperties = { width: rem(w), height: rem(h), ...(r !== undefined ? { borderRadius: rem(r) } : {}) }
  return <span className="skel" aria-hidden="true" style={style} />
}

/** Doc 2 5.9: only while waiting for the board, with a word beside it. */
export function Spinner({ size = 20, onDark }: { size?: 18 | 20 | 22; onDark?: boolean }) {
  return <span className={onDark ? 'spin sp dark' : 'spin sp'} aria-hidden="true" style={{ width: rem(size), height: rem(size) }} />
}

/** Doc 2 5.9: the steps bar of first-time setup. */
export function Progress({ steps, done }: { steps: number; done: number }) {
  return (
    <div
      className="prog"
      role="progressbar"
      aria-label="ขั้นตอน"
      aria-valuemin={0}
      aria-valuemax={steps}
      aria-valuenow={done}
      aria-valuetext={`ขั้นที่ ${done} จาก ${steps}`}
      style={{ gridTemplateColumns: `repeat(${steps}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: steps }, (_, i) => (
        <i key={i} className={i < done ? 'on' : undefined} />
      ))}
    </div>
  )
}
