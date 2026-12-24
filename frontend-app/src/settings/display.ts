export type ThemeChoice = 'light' | 'dark' | 'system'
export type TextSize = 'normal' | 'large' | 'xlarge'
export type NavStyle = 'floating' | 'top' | 'drawer'

export interface Display {
  theme: ThemeChoice
  textSize: TextSize
  navStyle: NavStyle
  motion: boolean
  vibrate: boolean
  /** baht per kWh */
  unitPrice: number
}

export const DEFAULT_DISPLAY: Display = {
  theme: 'light',
  textSize: 'normal',
  navStyle: 'floating',
  motion: true,
  vibrate: true,
  unitPrice: 5,
}

export const TEXT_SCALE: Record<TextSize, string> = { normal: '100%', large: '115%', xlarge: '130%' }

const THEMES: ThemeChoice[] = ['light', 'dark', 'system']
const SIZES: TextSize[] = ['normal', 'large', 'xlarge']
const NAV_STYLES: NavStyle[] = ['floating', 'top', 'drawer']

/** Read the stored value field by field: anything of the wrong type or out of range falls back to its default. */
export function parseDisplay(raw: unknown): Display {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_DISPLAY
  return {
    theme: THEMES.includes(r.theme as ThemeChoice) ? (r.theme as ThemeChoice) : d.theme,
    textSize: SIZES.includes(r.textSize as TextSize) ? (r.textSize as TextSize) : d.textSize,
    navStyle: NAV_STYLES.includes(r.navStyle as NavStyle) ? (r.navStyle as NavStyle) : d.navStyle,
    motion: typeof r.motion === 'boolean' ? r.motion : d.motion,
    vibrate: typeof r.vibrate === 'boolean' ? r.vibrate : d.vibrate,
    unitPrice:
      typeof r.unitPrice === 'number' && Number.isFinite(r.unitPrice) && r.unitPrice >= 1 && r.unitPrice <= 15 ? r.unitPrice : d.unitPrice,
  }
}
