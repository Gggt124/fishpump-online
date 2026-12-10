// Line icons of the design board (fp.css .i-* masks). They take the text colour.
export type IconName =
  | 'shield' | 'alert' | 'wifioff' | 'wifi' | 'temp' | 'drop' | 'fan' | 'snow' | 'filter' | 'guard' | 'zap'
  | 'phone' | 'check' | 'ccheck' | 'calert' | 'info' | 'eye' | 'bell' | 'chevd' | 'chevr' | 'chevl' | 'chart'
  | 'gear' | 'sun' | 'moon' | 'cpu' | 'x' | 'mail' | 'loader' | 'plus' | 'minus' | 'clock' | 'lock' | 'user' | 'logout' | 'grid' | 'download' | 'users'

export function Icon({ name, size }: { name: IconName; size?: 15 | 18 | 20 | 22 | 26 | 30 | 32 }) {
  return <span className={`i i-${name}${size ? ` s${size}` : ''}`} aria-hidden="true" />
}
