// Tab-scoped sessionStorage overlay for owner-to-customer impersonation.
// localStorage keeps the owner's tokens and preferences untouched across tabs.
import { JWT_KEY, REFRESH_KEY } from './types'

export interface ImpersonationMeta {
  userId: string
  customerId: string
  label: string
  email: string
  returnTo: string
}

export const IMP_JWT_KEY = 'fp.imp.jwt'
export const IMP_REFRESH_KEY = 'fp.imp.refresh'
export const IMP_META_KEY = 'fp.imp.meta'
export const IMP_DISPLAY_KEY = 'fp.imp.display'
export const IMP_POND_KEY = 'fp.imp.pond'

let activeFlag = false

export function isImpersonatingSession(): boolean {
  return activeFlag
}

export function setImpersonatingSession(active: boolean): void {
  activeFlag = active
}

function defaultSession(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

function sanitizeReturnTo(raw: string): string {
  if (typeof raw !== 'string') return '/shop'
  if (raw === '/shop' || raw.startsWith('/shop/')) return raw
  return '/shop'
}

function parseMeta(raw: string | null): ImpersonationMeta | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as Partial<ImpersonationMeta> | null
    if (
      !o ||
      typeof o.userId !== 'string' || !o.userId ||
      typeof o.customerId !== 'string' || !o.customerId ||
      typeof o.label !== 'string' || !o.label ||
      typeof o.email !== 'string' || !o.email ||
      typeof o.returnTo !== 'string'
    ) {
      return null
    }
    return {
      userId: o.userId,
      customerId: o.customerId,
      label: o.label,
      email: o.email,
      returnTo: sanitizeReturnTo(o.returnTo),
    }
  } catch {
    return null
  }
}

function mapKey(key: string): string | null {
  if (key === JWT_KEY) return IMP_JWT_KEY
  if (key === REFRESH_KEY) return IMP_REFRESH_KEY
  return null
}

export function readImpersonationDisplay(session = defaultSession()): string | null {
  try {
    return session?.getItem(IMP_DISPLAY_KEY) ?? null
  } catch {
    return null
  }
}

export function writeImpersonationDisplay(raw: string, session = defaultSession()): void {
  try {
    session?.setItem(IMP_DISPLAY_KEY, raw)
  } catch {
    // private mode or quota full: keep in-memory state only
  }
}

export function readImpersonationPond(session = defaultSession()): string | null {
  try {
    return session?.getItem(IMP_POND_KEY) ?? null
  } catch {
    return null
  }
}

export function writeImpersonationPond(id: string, session = defaultSession()): void {
  try {
    session?.setItem(IMP_POND_KEY, id)
  } catch {
    // private mode or quota full
  }
}

export function clearImpersonationPond(session = defaultSession()): void {
  try {
    session?.removeItem(IMP_POND_KEY)
  } catch {
    // ignore storage errors
  }
}

export function clearImpersonationCaches(session = defaultSession()): void {
  try {
    session?.removeItem(IMP_DISPLAY_KEY)
    session?.removeItem(IMP_POND_KEY)
  } catch {
    // ignore storage errors
  }
}

export interface ImpersonateStorage {
  storage: Storage
  read(): ImpersonationMeta | null
  enter(meta: ImpersonationMeta, jwt: string, refreshToken: string): void
  clear(): void
  clearCaches(): void
}

export function createImpersonateStorage(base: Storage, session?: Storage): ImpersonateStorage {
  const read = (): ImpersonationMeta | null => {
    if (!session) return null
    try {
      const raw = session.getItem(IMP_META_KEY)
      const parsed = parseMeta(raw)
      if (!parsed && raw !== null) {
        session.removeItem(IMP_META_KEY)
        session.removeItem(IMP_JWT_KEY)
        session.removeItem(IMP_REFRESH_KEY)
      }
      setImpersonatingSession(parsed !== null)
      return parsed
    } catch {
      setImpersonatingSession(false)
      return null
    }
  }

  const clear = (): void => {
    if (session) {
      try {
        session.removeItem(IMP_META_KEY)
        session.removeItem(IMP_JWT_KEY)
        session.removeItem(IMP_REFRESH_KEY)
      } catch {
        // ignore storage errors
      }
    }
    setImpersonatingSession(false)
  }

  const enter = (meta: ImpersonationMeta, jwt: string, refreshToken: string): void => {
    if (!session) throw new Error('impersonation storage unavailable')
    const clean: ImpersonationMeta = { ...meta, returnTo: sanitizeReturnTo(meta.returnTo) }
    session.setItem(IMP_JWT_KEY, jwt)
    session.setItem(IMP_REFRESH_KEY, refreshToken)
    session.setItem(IMP_META_KEY, JSON.stringify(clean))
    setImpersonatingSession(true)
  }

  const storage: Storage = {
    get length() {
      return base.length
    },
    clear: () => base.clear(),
    key: (i) => base.key(i),
    getItem(k) {
      const mapped = mapKey(k)
      if (mapped && read() && session) return session.getItem(mapped)
      return base.getItem(k)
    },
    setItem(k, v) {
      const mapped = mapKey(k)
      if (mapped && read() && session) {
        session.setItem(mapped, v)
        return
      }
      base.setItem(k, v)
    },
    removeItem(k) {
      const mapped = mapKey(k)
      if (mapped && read() && session) {
        session.removeItem(mapped)
        return
      }
      base.removeItem(k)
    },
  }

  return {
    storage,
    read,
    enter,
    clear,
    clearCaches: () => clearImpersonationCaches(session ?? null),
  }
}
