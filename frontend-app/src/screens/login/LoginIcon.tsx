import type { CSSProperties } from 'react'

export type LoginIconName = 'calert' | 'x' | 'eye' | 'chevl' | 'mail' | 'loader'

const PATHS: Record<LoginIconName, string> = {
  calert: "<circle cx='12' cy='12' r='10'/><path d='M12 8v4'/><path d='M12 16h.01'/>",
  x: "<path d='M18 6 6 18M6 6l12 12'/>",
  eye: "<path d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z'/><circle cx='12' cy='12' r='3'/>",
  chevl: "<path d='m15 18-6-6 6-6'/>",
  mail: "<rect x='2' y='4' width='20' height='16' rx='2'/><path d='m22 7-10 6L2 7'/>",
  loader: "<path d='M21 12a9 9 0 1 1-6.22-8.56'/>",
}

function maskUrl(name: LoginIconName): string {
  const sw = name === 'chevl' || name === 'loader' ? 2.4 : name === 'x' ? 2.2 : 2
  return `url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='${sw}' stroke-linecap='round' stroke-linejoin='round'>${PATHS[name]}</svg>")`
}

/** Monochrome mask icons scoped to the Koi/Gold login screen (.lg). */
export function LoginIcon({ name, size = 24 }: { name: LoginIconName; size?: 15 | 18 | 20 | 22 | 24 | 26 | 30 | 32 | 40 }) {
  const cls = [
    'i',
    size === 24 ? '' : `s${size}`,
    name === 'loader' ? 'i-loader' : '',
  ].filter(Boolean).join(' ')
  return <span className={cls} style={{ '--m': maskUrl(name) } as CSSProperties} aria-hidden="true" />
}
