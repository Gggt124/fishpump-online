type Rgba = [number, number, number, number]

function parse(color: string): Rgba {
  const c = color.trim().toLowerCase()
  if (c.startsWith('#')) {
    let h = c.slice(1)
    if (h.length === 3) h = h.split('').map((x) => x + x).join('')
    const n = parseInt(h.slice(0, 6), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]
  }
  const m = c.match(/^rgba?\(([^)]+)\)$/)
  if (!m) throw new Error(`unsupported colour: ${color}`)
  const [r, g, b, a = '1'] = m[1].split(',').map((x) => x.trim())
  return [Number(r), Number(g), Number(b), Number(a)]
}

function over(top: Rgba, base: Rgba): Rgba {
  const a = top[3]
  return [top[0] * a + base[0] * (1 - a), top[1] * a + base[1] * (1 - a), top[2] * a + base[2] * (1 - a), 1]
}

function luminance([r, g, b]: Rgba): number {
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG 2.1 contrast ratio of fg on bg. A translucent bg (or fg) is composited over base first. */
export function contrast(fg: string, bg: string, base: string): number {
  const baseC = parse(base)
  const bgC = over(parse(bg), baseC)
  const fgC = over(parse(fg), bgC)
  const [l1, l2] = [luminance(fgC), luminance(bgC)].sort((a, b) => b - a)
  return (l1 + 0.05) / (l2 + 0.05)
}
