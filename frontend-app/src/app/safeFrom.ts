import type { Role } from '@/domain/permissions'

/** Returns same-origin app path + query + hash, or null for unsafe/external/login redirects. */
export function safeFrom(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(value)) return null
  if (value === '/login' || value.startsWith('/login?') || value.startsWith('/login/')) return null
  return value
}

/** Returns true only when `path` belongs to the signed-in role's area (prevents cross-role redirects after login). */
export function isPathAllowedForRole(path: string, role: Role | null): boolean {
  if (!role) return false
  let pathname: string
  let searchParams: URLSearchParams
  try {
    const parsed = new URL(path, 'https://app.invalid')
    pathname = parsed.pathname
    searchParams = parsed.searchParams
  } catch {
    return false
  }
  if (pathname === '/') return true
  const isShopPath = pathname === '/shop' || pathname.startsWith('/shop/')
  if (role === 'owner' || role === 'technician') {
    if (isShopPath) return true
    return /^\/pond\/[^/]+(\/.*)?$/.test(pathname) && searchParams.get('preview') === '1'
  }
  return !isShopPath
}

/** Returns the URL unchanged only when it is a valid https:// (or tg://) URL, else null. */
export function safeExternalUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const parsed = new URL(value.trim())
    if (parsed.protocol === 'https:' || parsed.protocol === 'tg:') return parsed.href
    return null
  } catch {
    return null
  }
}

/** Returns a safe `/shop...` back target from router state, falling back to `/shop`. */
export function safeShopBack(state: unknown): string {
  const raw = state && typeof state === 'object' ? (state as { backTo?: unknown }).backTo : undefined
  const safe = safeFrom(raw)
  return safe && (safe === '/shop' || safe.startsWith('/shop/')) ? safe : '/shop'
}

/** Returns `{ backTo }` state to forward through pond child routes when `pondBackTo` is a safe `/shop...` path. */
export function pondBackStateOf(state: unknown): { backTo: string } | undefined {
  const raw = state && typeof state === 'object' ? (state as { pondBackTo?: unknown }).pondBackTo : undefined
  const safe = safeFrom(raw)
  return safe && (safe === '/shop' || safe.startsWith('/shop/')) ? { backTo: safe } : undefined
}
