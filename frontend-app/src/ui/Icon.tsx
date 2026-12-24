import { useId } from 'react'
import { ICONS } from './icons.gen'

// Doc 2 3.1. The short names map to Solar icons through scripts/gen-icons.mjs (icons.gen.ts is generated).
export type IconName = 'add' | 'bad' | 'bell' | 'cal' | 'chart' | 'chart2' | 'clock' | 'close' | 'cloudx' | 'cool' | 'cpu'
  | 'dl' | 'eye' | 'fw' | 'gear' | 'graph' | 'guard' | 'help' | 'hour' | 'info' | 'key' | 'link' | 'linkx' | 'list'
  | 'lock' | 'login' | 'logout' | 'mail' | 'menu' | 'moon' | 'off' | 'ok' | 'palette' | 'pause' | 'pen' | 'people' | 'ph'
  | 'phone' | 'phone2' | 'play' | 'plug' | 'pond' | 'power' | 'powerbtn' | 'pump' | 'restart' | 'search' | 'shield'
  | 'shieldx' | 'shop' | 'sound' | 'sun' | 'temp' | 'text' | 'tg' | 'timer' | 'todo' | 'trash' | 'tune' | 'unlock'
  | 'user' | 'userplus' | 'users' | 'vibe' | 'wallet' | 'warn' | 'wash' | 'water' | 'wifi' | 'right' | 'back' | 'down' | 'up' | 'arrow'
export type Tone = 'temp' | 'ph' | 'power' | 'pump' | 'blue' | 'cool' | 'wash' | 'guard' | 'warn' | 'bad' | 'off' | 'idle'

export const NEUTRAL_ICONS: ReadonlySet<IconName> = new Set<IconName>(['lock', 'pen', 'cloudx', 'trash', 'phone'])

export function Icon({ name, size = 22, style = 'line', tone }: {
  name: IconName
  size?: 16 | 18 | 20 | 22 | 24 | 26 | 28 | 30 | 34
  style?: 'duo' | 'line'
  tone?: Tone
}) {
  const uid = useId().replace(/[^A-Za-z0-9]/g, '')
  // a body with masks names them (SVG...): give each Icon its own names, so two of the same icon never share a mask id
  const body = ICONS[name][style === 'duo' && !NEUTRAL_ICONS.has(name) ? 'duo' : 'line'].replace(/SVG(\w+)/g, `SVG${uid}$1`)
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={tone ? `t-${tone}` : undefined}
      // the bodies come from our own committed, generated file (icons.gen.ts)
      dangerouslySetInnerHTML={{ __html: body }}
    />
  )
}
