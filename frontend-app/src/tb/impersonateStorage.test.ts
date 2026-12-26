import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearImpersonationCaches,
  clearImpersonationPond,
  createImpersonateStorage,
  IMP_DISPLAY_KEY,
  IMP_JWT_KEY,
  IMP_META_KEY,
  IMP_POND_KEY,
  IMP_REFRESH_KEY,
  isImpersonatingSession,
  readImpersonationDisplay,
  readImpersonationPond,
  setImpersonatingSession,
  writeImpersonationDisplay,
  writeImpersonationPond,
  type ImpersonationMeta,
} from './impersonateStorage'
import { JWT_KEY, REFRESH_KEY } from './types'

function memStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => {
      m.delete(k)
    },
    setItem: (k, v) => {
      m.set(k, v)
    },
  }
}

const META: ImpersonationMeta = {
  userId: 'u1',
  customerId: 'c1',
  label: 'คุณสมชาย',
  email: 'somchai@gmail.com',
  returnTo: '/shop/customers/c1',
}

describe('impersonateStorage', () => {
  beforeEach(() => {
    sessionStorage.clear()
    setImpersonatingSession(false)
  })

  it('passes through to localStorage when not impersonating', () => {
    const base = memStorage()
    const session = memStorage()
    const ov = createImpersonateStorage(base, session)
    ov.storage.setItem(JWT_KEY, 'owner-jwt')
    ov.storage.setItem(REFRESH_KEY, 'owner-ref')
    expect(ov.read()).toBeNull()
    expect(ov.storage.getItem(JWT_KEY)).toBe('owner-jwt')
    expect(base.getItem(JWT_KEY)).toBe('owner-jwt')
    expect(session.length).toBe(0)
  })

  it('isolates customer JWT/refresh in sessionStorage without modifying owner localStorage', () => {
    const base = memStorage()
    const session = memStorage()
    base.setItem(JWT_KEY, 'owner-jwt')
    base.setItem(REFRESH_KEY, 'owner-ref')
    const ov = createImpersonateStorage(base, session)

    ov.enter(META, 'cust-jwt', 'cust-ref')
    expect(ov.read()).toEqual(META)
    expect(isImpersonatingSession()).toBe(true)
    expect(ov.storage.getItem(JWT_KEY)).toBe('cust-jwt')
    expect(ov.storage.getItem(REFRESH_KEY)).toBe('cust-ref')
    expect(base.getItem(JWT_KEY)).toBe('owner-jwt')
    expect(base.getItem(REFRESH_KEY)).toBe('owner-ref')
    expect(session.getItem(IMP_JWT_KEY)).toBe('cust-jwt')
    expect(session.getItem(IMP_REFRESH_KEY)).toBe('cust-ref')

    ov.storage.setItem(JWT_KEY, 'cust-jwt-2')
    expect(session.getItem(IMP_JWT_KEY)).toBe('cust-jwt-2')
    expect(base.getItem(JWT_KEY)).toBe('owner-jwt')

    ov.storage.removeItem(JWT_KEY)
    expect(session.getItem(IMP_JWT_KEY)).toBeNull()
    expect(base.getItem(JWT_KEY)).toBe('owner-jwt')

    ov.clear()
    expect(ov.read()).toBeNull()
    expect(isImpersonatingSession()).toBe(false)
    expect(ov.storage.getItem(JWT_KEY)).toBe('owner-jwt')
    expect(session.getItem(IMP_META_KEY)).toBeNull()
  })

  it('clears corrupt metadata and restores owner passthrough', () => {
    const base = memStorage()
    const session = memStorage()
    base.setItem(JWT_KEY, 'owner-jwt')
    session.setItem(IMP_META_KEY, '{bad-json')
    const ov = createImpersonateStorage(base, session)
    expect(ov.read()).toBeNull()
    expect(session.getItem(IMP_META_KEY)).toBeNull()
    expect(ov.storage.getItem(JWT_KEY)).toBe('owner-jwt')
  })

  it('sanitizes non-shop returnTo to /shop', () => {
    const ov = createImpersonateStorage(memStorage(), memStorage())
    ov.enter({ ...META, returnTo: 'https://evil.example' }, 'c-jwt', 'c-ref')
    expect(ov.read()?.returnTo).toBe('/shop')
  })

  it('stores display and last pond caches in sessionStorage only', () => {
    writeImpersonationDisplay('{"theme":"dark"}')
    writeImpersonationPond('d9')
    expect(sessionStorage.getItem(IMP_DISPLAY_KEY)).toBe('{"theme":"dark"}')
    expect(sessionStorage.getItem(IMP_POND_KEY)).toBe('d9')
    expect(readImpersonationDisplay()).toBe('{"theme":"dark"}')
    expect(readImpersonationPond()).toBe('d9')
    clearImpersonationPond()
    expect(readImpersonationPond()).toBeNull()
    expect(readImpersonationDisplay()).toBe('{"theme":"dark"}')
    clearImpersonationCaches()
    expect(readImpersonationDisplay()).toBeNull()
    expect(readImpersonationPond()).toBeNull()
  })
})
