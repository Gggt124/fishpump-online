// What the shop overview shows for every pond: counts, order, search, and "last seen" wording.
import type { Level } from './pond'
import type { ShopPond } from '@/shop/useShopPonds'

export interface Counts {
  bad: number
  off: number
  warn: number
  ok: number
}

/** A pond that could not be read, or is not read yet, is offline: never normal. */
export function levelOf(p: ShopPond): Level {
  return p.failed || !p.view ? 'off' : p.view.level
}

export function countLevels(ponds: ShopPond[]): Counts {
  const c: Counts = { bad: 0, off: 0, warn: 0, ok: 0 }
  for (const p of ponds) c[levelOf(p)]++
  return c
}

const ORDER: Record<Level, number> = { bad: 0, off: 1, warn: 2, ok: 3 }

/** Danger first, then offline, warnings, normal; then by pond name. */
export function shopOrder(ponds: ShopPond[]): ShopPond[] {
  return [...ponds].sort((a, b) => ORDER[levelOf(a)] - ORDER[levelOf(b)] || a.name.localeCompare(b.name, 'th'))
}

export function matchSearch(p: ShopPond, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return [p.name, p.customerTitle ?? '', p.deviceName].some((t) => t.toLowerCase().includes(needle))
}

export function lastSeenText(ts: number | null, now: number): string {
  if (ts === null) return 'ไม่เคย'
  const sec = Math.max(0, (now - ts) / 1000)
  if (sec < 90) return 'ตอนนี้'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} นาทีที่แล้ว`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} ชม. ที่แล้ว`
  return `${Math.floor(h / 24)} วันที่แล้ว`
}
