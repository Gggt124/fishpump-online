// Colour tokens from fp.css of the design board (light :root and .ph.dark).
// Keep these in step with tokens.css; contrast.test.ts checks the text pairs.
export const TOKEN_NAMES = [
  'bg', 'surface', 'surface2', 'ink', 'ink2', 'ink3', 'line', 'brand', 'brand-ink', 'gold',
  'ok', 'ok-bg', 'warn', 'warn-bg', 'bad', 'bad-bg', 'off', 'off-bg', 'field', 'field-line',
  'p-pump', 'p-pump-i', 'p-cool', 'p-cool-i', 'p-filter', 'p-filter-i', 'p-guard', 'p-guard-i', 'p-power', 'p-power-i',
] as const
export type TokenName = (typeof TOKEN_NAMES)[number]

export const TOKENS_LIGHT: Record<TokenName, string> = {
  bg: '#edf1f0', surface: '#ffffff', surface2: '#f3f6f5',
  ink: '#14211e', ink2: '#45544f', ink3: '#5c6b66', line: '#e3e9e7',
  brand: '#12423b', 'brand-ink': '#ffffff', gold: '#b08a43',
  ok: '#1d7a52', 'ok-bg': '#e3f3e9', warn: '#8a5a00', 'warn-bg': '#fdf0d6',
  bad: '#b93420', 'bad-bg': '#fde8e3', off: '#5c6b66', 'off-bg': '#e6ebe9',
  field: '#ffffff', 'field-line': '#c3cfcb',
  'p-pump': '#dcebf7', 'p-pump-i': '#1f5a85', 'p-cool': '#e7e5f7', 'p-cool-i': '#4a459c',
  'p-filter': '#f1ebdc', 'p-filter-i': '#6a5626', 'p-guard': '#dcefee', 'p-guard-i': '#22605e',
  'p-power': '#f3e6f1', 'p-power-i': '#7a3e76',
}

export const TOKENS_DARK: Record<TokenName, string> = {
  bg: '#06120f', surface: '#0f211d', surface2: '#172d28',
  ink: '#f1ebdd', ink2: '#c9d6d1', ink3: '#a9bdb7', line: 'rgba(241,235,221,.14)',
  brand: '#c9a45c', 'brand-ink': '#13201d', gold: '#c9a45c',
  ok: '#7cc9a2', 'ok-bg': 'rgba(124,201,162,.16)', warn: '#e6b54a', 'warn-bg': 'rgba(230,181,74,.16)',
  bad: '#f0806f', 'bad-bg': 'rgba(240,113,95,.16)', off: '#a9bdb7', 'off-bg': 'rgba(255,255,255,.08)',
  field: 'rgba(255,255,255,.05)', 'field-line': 'rgba(201,164,92,.4)',
  'p-pump': 'rgba(120,170,225,.16)', 'p-pump-i': '#a3c9ee', 'p-cool': 'rgba(160,150,240,.16)', 'p-cool-i': '#bdb7f3',
  'p-filter': 'rgba(220,200,150,.14)', 'p-filter-i': '#dcc89c', 'p-guard': 'rgba(120,205,195,.15)', 'p-guard-i': '#97d5cd',
  'p-power': 'rgba(225,150,215,.15)', 'p-power-i': '#e3acdb',
}

/** Text colour on background pairs the screens use. */
export const TEXT_PAIRS: Array<[TokenName, TokenName]> = [
  ...(['ink', 'ink2', 'ink3'] as const).flatMap((fg) =>
    (['bg', 'surface', 'surface2'] as const).map((bg) => [fg, bg] as [TokenName, TokenName])),
  ...(['ok', 'warn', 'bad', 'off'] as const).flatMap((s) =>
    [[s, `${s}-bg`], [s, 'surface']] as Array<[TokenName, TokenName]>),
  ['brand-ink', 'brand'], ['brand', 'surface'],
  ['p-pump-i', 'p-pump'], ['p-cool-i', 'p-cool'], ['p-filter-i', 'p-filter'], ['p-guard-i', 'p-guard'], ['p-power-i', 'p-power'],
]
