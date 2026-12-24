/**
 * F design tokens, the one place colours live (doc 1 section 3). tokensCss.ts renders them to styles/f/tokens.css.
 * Colour names and values: doc 1 4.1-4.5 and 8 (scrim), doc 2 10. Scale: doc 1 5-8 and 10.
 */
type Pair = { light: string; dark: string }
const t = (light: string, dark: string): Pair => ({ light, dark })

const COLOURS = {
  // doc 1 4.1 surfaces and lines
  page: t('#FFFFFF', '#0E131C'),
  surface: t('#FFFFFF', '#161C27'),
  sidebar: t('#FFFFFF', '#121822'),
  'bar-bg': t('#FFFFFF', '#161C27'),
  field: t('#FFFFFF', '#1C2330'),
  popover: t('#FFFFFF', '#1B2230'),
  hover: t('#F2F4F7', 'rgba(255,255,255,.05)'),
  selected: t('#EEF4FF', 'rgba(74,157,255,.14)'),
  'th-bg': t('#FAFBFC', '#141A25'),
  skeleton: t('#F8F9FB', '#2A3344'),
  line: t('#EEF0F4', 'rgba(255,255,255,.07)'),
  hair: t('#E6E9EF', 'rgba(255,255,255,.08)'),
  'field-line': t('#D9DEE6', 'rgba(255,255,255,.1)'),
  'off-line': t('#DFE4EB', 'rgba(255,255,255,.14)'),
  track: t('#E8ECF2', '#283041'),
  'tick-off': t('#E3E8EF', '#2A3344'), // the gauge's unlit ticks (the board's --tickOff)
  // doc 1 4.2 text
  ink: t('#13213D', '#E9EEF6'),
  ink2: t('#46536E', '#B4BFD1'),
  ink3: t('#5C6982', '#8B97AB'),
  'on-primary': t('#FFFFFF', '#FFFFFF'),
  // doc 1 4.3 primary blue
  primary: t('#1570E8', '#1570E8'),
  'primary-hover': t('#1263D0', '#1263D0'),
  accent: t('#1A7CF5', '#4A9DFF'),
  'primary-ink': t('#0B5FD0', '#7DBBFF'),
  'primary-soft': t('#EAF2FF', 'rgba(74,157,255,.16)'),
  'primary-line': t('rgba(26,124,245,.28)', 'rgba(74,157,255,.4)'),
  // doc 1 4.4 status
  ok: t('#087A50', '#3DD39A'),
  'ok-bg': t('#E2F5EB', 'rgba(61,211,154,.14)'),
  warn: t('#9A5200', '#FFB966'),
  'warn-bg': t('#FFF4E5', 'rgba(255,185,102,.14)'),
  bad: t('#C22F15', '#FF7F62'),
  'bad-bg': t('#FFEAE4', 'rgba(255,127,98,.15)'),
  off: t('#5C6982', '#97A3B8'),
  danger: t('#D92D20', '#D92D20'),
  // doc 1 4.5 device tones: main layer, then the faint "duo" layer
  'tone-temp': t('#0A7FD6', '#5EBBFF'),
  'tone-temp-duo': t('#5ACCFF', '#2C86D9'),
  'tone-ph': t('#0C8F63', '#45D69C'),
  'tone-ph-duo': t('#52DCA6', '#1F8F63'),
  'tone-power': t('#D02C84', '#FF7FC0'),
  'tone-power-duo': t('#FF86C8', '#B02A73'),
  'tone-pump': t('#0A6CF0', '#6AAEFF'),
  'tone-pump-duo': t('#49B6FF', '#2F73D9'),
  'tone-cool': t('#5B45EE', '#A493FF'),
  'tone-cool-duo': t('#A493FF', '#5B45EE'),
  'tone-wash': t('#0B87A3', '#4ED6EA'),
  'tone-wash-duo': t('#4ED6EA', '#1B8FA3'),
  'tone-guard': t('#0A8F78', '#3AD8B8'),
  'tone-guard-duo': t('#34D6B6', '#178F78'),
  'tone-warn': t('#B25E00', '#FFB966'),
  'tone-warn-duo': t('#FFB547', '#B26A10'),
  'tone-bad': t('#D3341C', '#FF7F62'),
  'tone-bad-duo': t('#FF8A6B', '#C0391E'),
  'tone-off': t('#7A879C', '#8B97AB'),
  'tone-off-duo': t('#AEB9CB', '#4C5669'),
  'tone-idle': t('#46536E', '#B4BFD1'),
  // doc 1 8 scrim
  scrim: t('rgba(16,24,40,.25)', 'rgba(16,24,40,.25)'),
  // doc 2 10 component tokens
  'switch-off': t('#D9DEE6', '#323C50'),
  'tile-selected': t('#F5F9FF', 'rgba(74,157,255,.1)'),
  'card-hover-ring': t('#C9D3E1', 'rgba(255,255,255,.16)'),
  'toast-bg': t('#13213D', '#13213D'),
  'toast-bad-bg': t('#A02C16', '#A02C16'),
  'toast-ic-info': t('#7CC4FF', '#7CC4FF'),
  'toast-ic-done': t('#5BE0A8', '#5BE0A8'),
  'toast-ic-bad': t('#FFD2C7', '#FFD2C7'),
  'tooltip-bg': t('#13213D', '#E9EEF6'),
  'appbar-title': t('#0B5FD0', '#7DBBFF'),
  'ok-hero': t('#EDFAF4', 'rgba(61,211,154,.1)'),
  'chart-band': t('#DCEBFF', 'rgba(74,157,255,.2)'),
  'ai-bad': t('#FFE6DF', 'rgba(255,127,98,.16)'),
  'ai-warn': t('#FFF0D9', 'rgba(255,185,102,.16)'),
  'ai-blue': t('#E2EEFF', 'rgba(74,157,255,.16)'),
  'ai-off': t('#E1E7F0', '#252D3C'),
  'pump-off-bg': t('#F3F5F8', '#1C2330'),
} as const

export type FToken = keyof typeof COLOURS
export const F_TOKENS: Record<FToken, Pair> = COLOURS

/** Text pairs that must read at 4.5:1 or more (doc 1 4.6). Translucent backgrounds are composited over `surface`. */
export const F_TEXT_PAIRS: Array<[fg: FToken, bg: FToken]> = [
  ['ink', 'surface'],
  ['ink2', 'surface'],
  ['ink3', 'surface'],
  ['primary-ink', 'surface'],
  ['primary-ink', 'selected'],
  ['on-primary', 'primary'],
  ['on-primary', 'danger'],
  ['ok', 'ok-bg'],
  ['ok', 'surface'],
  ['warn', 'warn-bg'],
  ['warn', 'surface'],
  ['bad', 'bad-bg'],
  ['bad', 'surface'],
]

/** Sizes are in rem (16px = 1rem) so the text-size setting on the root font-size scales them. */
const SHADOW = {
  'ring-card': '0 0 0 1px #E4E7EC, 0 1px 2px rgba(16,24,40,.04)',
  'ring-well': 'inset 0 0 0 1px var(--hair)',
  'ring-field': '0 0 0 1px var(--field-line)',
  pop: '0 0 0 1px var(--hair), 0 18px 40px -14px rgba(16,24,40,.24)',
  drawer: '-20px 0 50px -20px rgba(16,24,40,.35)',
  sheet: '0 -10px 40px -12px rgba(16,24,40,.3)',
  modal: '0 0 0 1px var(--hair), 0 30px 60px -20px rgba(16,24,40,.45)',
  'pump-off': '0 0 0 1px #E1E5EC',
  'pump-on': '0 1px 2px rgba(16,24,40,.08), 0 8px 18px -8px rgba(26,124,245,.6)',
  knob: '0 1px 3px rgba(16,24,40,.25)',
  pill: '0 0 0 1px rgba(16,24,40,.07), 0 10px 26px -10px rgba(16,24,40,.28), 0 2px 6px rgba(16,24,40,.06)',
}

export const F_SCALE = {
  // doc 1 6: 4px base steps
  space: {
    2: '.125rem', 4: '.25rem', 6: '.375rem', 8: '.5rem', 10: '.625rem', 12: '.75rem',
    14: '.875rem', 16: '1rem', 20: '1.25rem', 24: '1.5rem', 28: '1.75rem', 32: '2rem',
  } as Record<string, string>,
  // doc 1 7; card-phone is r-xl and card-desk is r-lg
  radius: {
    xs: '.375rem', sm: '.5625rem', md: '.75rem', lg: '.875rem', xl: '1rem', sheet: '1.5rem', full: '999px',
    'card-phone': '1rem', 'card-desk': '.875rem',
  } as Record<string, string>,
  // doc 1 8; `dark` replaces the same name in dark mode
  shadow: SHADOW as Record<string, string>,
  shadowDark: {
    'ring-card': '0 0 0 1px rgba(255,255,255,.07)',
    'pump-off': '0 0 0 1px rgba(255,255,255,.08)',
    'pump-on': '0 8px 18px -8px rgba(74,157,255,.55)',
    pill: '0 0 0 1px rgba(255,255,255,.12), 0 14px 32px -10px rgba(0,0,0,.65)',
  } as Record<string, string>,
  // doc 1 10: full transition strings, every duration times --m
  motion: {
    fast: 'calc(var(--m) * .18s) ease-out',
    base: 'calc(var(--m) * .2s) ease',
    move: 'calc(var(--m) * .26s) cubic-bezier(.3,.8,.3,1)',
    panel: 'calc(var(--m) * .28s) cubic-bezier(.2,.8,.2,1)',
    enter: 'calc(var(--m) * .16s) cubic-bezier(.05,.7,.1,1)',
    exit: 'calc(var(--m) * .11s) cubic-bezier(.3,0,.8,.15)',
    'panel-exit': 'calc(var(--m) * .18s) cubic-bezier(.3,0,.8,.15)',
    std: 'calc(var(--m) * .26s) cubic-bezier(.2,0,0,1)',
  } as Record<string, string>,
  // doc 1 8: overlays share one layer and stack in DOM (open) order; a toast is above them all
  z: { overlay: '30', toast: '60' } as Record<string, string>,
  // doc 1 5: [phone size, desk size] in rem; the desk one applies under .f.fd
  text: {
    caption: ['.75rem', '.75rem'],
    small: ['.8125rem', '.8125rem'],
    body: ['.9375rem', '.875rem'],
    'title-s': ['1rem', '1rem'],
    title: ['1.0625rem', '1.5rem'],
    value: ['1.5rem', '1.75rem'],
    'value-l': ['2rem', '2.5rem'],
  } as Record<string, [string, string]>,
}
