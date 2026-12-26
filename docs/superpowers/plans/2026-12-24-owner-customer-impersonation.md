# Owner Customer Impersonation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow the shop owner (`TENANT_ADMIN`) to enter and operate the full customer app as an activated customer via ThingsBoard impersonation (`GET /api/user/{userId}/token`) inside an isolated tab-scoped `sessionStorage` overlay, without exposing plaintext passwords or touching `thingsboard/`, `notify/`, or `firmware/`.

**Architecture:** `window.localStorage` always retains the owner's untouched JWT/refresh tokens and personal `fp.display`/`fp.pond` caches. A new `impersonateStorage.ts` overlay routes JWT/refresh (`fp.imp.jwt`/`fp.imp.refresh`), metadata (`fp.imp.meta`), display cache (`fp.imp.display`), and last pond (`fp.imp.pond`) to `sessionStorage` for the active tab only, so refreshing preserves customer mode, opening/closing tabs keeps the owner intact, and REST/WebSocket/`fp-notify` work natively with the customer's JWT.

**Tech Stack:** React 19, TypeScript, React Router, TanStack Query, Vite, Vitest, Testing Library, `vitest-axe`, `oxlint`, Node test runner (`e2e/mock-tb/server.test.mjs`).

## Global Constraints

- **Scope:** Modify only files under `frontend-app/` and `docs/` (`thingsboard/`, `notify/`, `firmware/` are strictly read-only). Stay on branch `feature/frontend-app-3a`.
- **Forbidden git actions:** Never stage `frontend-app/e2e/zz-shots.spec.ts`, `frontend-app/dist/`, `firmware/.vscode/settings.json`, `.claude/launch.json`, `.superpowers/`, `design/canvas/`, or `design/look-check-*/`. Never run `git stash`, `git reset`, or `git checkout --`.
- **Design System:** Tokens only (`--warn`, `--warn-bg`, `--line`, `--ink`, `--page` — zero `#hex`/`rgb`/`rgba`/`hsl` literals, zero Tailwind colour utilities, zero `!important`), `<Icon />` only (use existing icons: `user`, `back`, `eye`), phone tap targets `>= 44 px`, text `>= 12 px`, zero `vitest-axe` violations across phone/desk and light/dark themes.
- **Layer rules (`src/arch.test.ts`):** Only `src/tb/` and `src/notify/client.ts` may call `fetch` or `WebSocket`. Do not import removed legacy paths. Do not change archived flags in `src/app/features.ts`.
- **Password & Security:** Never store or display plaintext/reversible passwords. Never call `/api/auth/logout` when exiting impersonation (so customer sessions and owner tokens remain valid).
- **Exact Thai UI Copy:**
  - Button label: `เข้าใช้งานในนามลูกค้า` · Busy: `กำลังเข้าสู่บัญชีลูกค้า…`
  - Exit button label: `กลับหน้าร้าน`
  - Banner (desk/narrow): `กำลังเข้าใช้งานในนาม {label} ({email})` · Banner (phone): `ในนาม {label}`
  - Unsaved exit dialog: `มีค่าที่ยังไม่ได้บันทึก ต้องการทิ้งที่แก้และกลับหน้าร้านไหม?` · Confirm: `ทิ้งที่แก้และกลับหน้าร้าน` · Cancel: `แก้ต่อ`
  - Ack confirm dialog: `จะบันทึกชื่อผู้รับทราบเป็น {label}` · Confirm: `รับทราบในนามลูกค้า` · Cancel: `ยกเลิก`
  - Expired customer session toast: `เซสชันลูกค้าหมดอายุ กลับหน้าร้านแล้ว`
  - Expired owner session login banner: `เซสชันเจ้าของหมดอายุ กรุณาเข้าสู่ระบบใหม่`
  - Telegram warning: `กำลังจัดการบัญชีของ {label} — ระวังอย่าเชื่อม Telegram ส่วนตัวของคุณเข้าบัญชีลูกค้า`
  - Password screen note: `เปลี่ยนรหัสผ่านลูกค้าจากโหมดนี้ไม่ได้ ให้ลูกค้าเปลี่ยนเองหรือส่งลิงก์ตั้งรหัสใหม่จากหน้ารายละเอียดลูกค้า`
  - Waiting owner note: `ลูกค้าต้องเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้`
  - SMTP note: `การส่งลิงก์ตั้งรหัสใหม่ต้องเปิดระบบอีเมล (SMTP) บนเซิร์ฟเวอร์ก่อน`
  - Fallback preview note: `ยังไม่มีบัญชีลูกค้าที่เปิดใช้งาน — ดูได้อย่างเดียว`
- **Verification commands run from `frontend-app/`.** Reference spec: `docs/superpowers/specs/2026-12-24-owner-customer-impersonation-design.md`.

---

## File Map

| File | Responsibility |
|---|---|
| `frontend-app/src/tb/impersonateStorage.ts` (new) | Tab-scoped `sessionStorage` overlay for impersonation tokens, metadata, display cache, and last pond + active flag helper |
| `frontend-app/src/tb/http.ts` | Add `resetSession()` to bump `sessionEpoch` and cancel in-flight refreshes on impersonation enter/exit |
| `frontend-app/src/tb/auth.ts` | Pass `'logout' \| 'auth_lost'` reason to `onLogout` listeners |
| `frontend-app/src/tb/shopAdmin.ts` | Add `impersonateUser(userId)` (`GET /api/user/{userId}/token`) |
| `frontend-app/src/tb/client.ts` | Wire `impersonationStorage`, add `impersonation()`, `enterImpersonation()`, `exitImpersonation()`, clear overlay on real `logout()` |
| `frontend-app/src/tb/browser.ts` | Pass `window.sessionStorage` as `impersonationStorage` |
| `frontend-app/src/test/fakeTb.ts` | Add impersonation test methods & `loseSession(reason)` |
| `frontend-app/src/settings/useDisplay.tsx` | Route display cache to `sessionStorage` while impersonating (never touching `localStorage['fp.display']`) |
| `frontend-app/src/pond/usePonds.ts` | Route `rememberPond`/`lastPond`/`clearLastPond` to `sessionStorage` while impersonating |
| `frontend-app/src/app/unsaved.tsx` | Export `hasUnsavedChanges()` dirty tracker synced by `useUnsavedGuard` |
| `frontend-app/src/app/session.tsx` | Manage `impersonation`, `impersonationNotice`, `loginNotice`, `startImpersonation`, `stopImpersonation`, `auth_lost` recovery, `signOut` guard, cache clearing |
| `frontend-app/src/app/routes.tsx` | `HomeRedirect` skips `/start` while impersonating; `LoginRoute` passes `loginNotice` |
| `frontend-app/src/screens/login/LoginScreen.tsx` | Render optional `notice` banner on `welcome` and `login` views |
| `frontend-app/src/app/shells/ShopF.tsx` | Show `impersonationNotice` toast and clear it inside `ShopFReady` |
| `frontend-app/src/app/ImpersonationBar.tsx` (new) | Persistent amber bar + `useExitImpersonation()` hook with dirty-form confirm dialog |
| `frontend-app/src/styles/f/shell.css` & `chart.css` | Layout CSS for `.imp-wrap`, `.imp-bar`, and `.imp-wrap .gfull` using existing tokens |
| `frontend-app/src/app/shells/CustomerF.tsx` | Mount `<ImpersonationBar />` above `<ShellProvider>` inside `<div className="imp-wrap">` |
| `frontend-app/src/screens/settings/SettingsScreen.tsx` | Hide password change and replace `ออกจากระบบ` with `กลับหน้าร้าน` while impersonating |
| `frontend-app/src/screens/settings/PasswordPanel.tsx` | Show read-only info note when `/settings/password` is opened directly while impersonating |
| `frontend-app/src/screens/pond/PondIndex.tsx` | Replace `ออกจากระบบ` with `กลับหน้าร้าน` in `NoPond` while impersonating |
| `frontend-app/src/screens/graph/GraphScreen.tsx` | Replace both `ออกจากระบบ` buttons with `กลับหน้าร้าน` in 0-pond empty state while impersonating |
| `frontend-app/src/screens/shop/impersonateError.ts` (new) | Shared `impersonateErrorText(e)` helper for `403`, `400`/`401`, and generic errors |
| `frontend-app/src/screens/shop/CustomerDetailPanel.tsx` | Add `เข้าใช้งานในนามลูกค้า` button, waiting-owner note, and SMTP note |
| `frontend-app/src/screens/shop/ShopPondScreen.tsx` | Replace `ดูแบบที่ลูกค้าเห็น` with `เข้าใช้งานในนามลูกค้า` (fallback `?preview=1` when unassigned/unactivated) |
| `frontend-app/src/screens/alerts/AlertDetailScreen.tsx` | Confirm dialog before `ack` while impersonating |
| `frontend-app/src/screens/alerts/AlertsFeedTab.tsx` | Confirm dialog before `ackAll` while impersonating |
| `frontend-app/src/screens/alerts/TelegramLinkScreen.tsx` | Warning note against linking owner's personal Telegram while impersonating |
| `frontend-app/e2e/mock-tb/server.mjs` & `server.test.mjs` | Add `GET /api/user/:userId/token` in `shopApi` + tests |
| `docs/frontend/map.md` & `docs/frontend/history.md` | Living Docs updates (module entry + ADR) |

---

### Task 1: Tab-scoped `impersonateStorage`, `http.resetSession()`, and `auth` logout reason

**Files:**
- Create: `frontend-app/src/tb/impersonateStorage.ts`
- Create: `frontend-app/src/tb/impersonateStorage.test.ts`
- Modify: `frontend-app/src/tb/http.ts:38-109,226-243`
- Modify: `frontend-app/src/tb/http.test.ts`
- Modify: `frontend-app/src/tb/auth.ts:15-28,58-61,93-99,167-172`
- Modify: `frontend-app/src/tb/auth.test.ts`

**Interfaces:**
- Produces in `src/tb/impersonateStorage.ts`:
  - `export interface ImpersonationMeta { userId: string; customerId: string; label: string; email: string; returnTo: string }`
  - `export const IMP_JWT_KEY = 'fp.imp.jwt'`
  - `export const IMP_REFRESH_KEY = 'fp.imp.refresh'`
  - `export const IMP_META_KEY = 'fp.imp.meta'`
  - `export const IMP_DISPLAY_KEY = 'fp.imp.display'`
  - `export const IMP_POND_KEY = 'fp.imp.pond'`
  - `export function isImpersonatingSession(): boolean`
  - `export function setImpersonatingSession(active: boolean): void`
  - `export function readImpersonationDisplay(): string | null`
  - `export function writeImpersonationDisplay(raw: string): void`
  - `export function readImpersonationPond(): string | null`
  - `export function writeImpersonationPond(id: string): void`
  - `export function clearImpersonationPond(): void`
  - `export function clearImpersonationCaches(): void`
  - `export function createImpersonateStorage(base: Storage, session?: Storage): ImpersonateStorage`
    where `ImpersonateStorage` has `{ storage: Storage; read(): ImpersonationMeta | null; enter(meta: ImpersonationMeta, jwt: string, refreshToken: string): void; clear(): void; clearCaches(): void }`
- Produces in `src/tb/http.ts`: `Http.resetSession(): void`
- Produces in `src/tb/auth.ts`: `LogoutReason = 'logout' | 'auth_lost'` and `onLogout(cb: (reason?: LogoutReason) => void): () => void`

- [ ] **Step 1: Write failing tests for `impersonateStorage`, `http.resetSession()`, and `auth` logout reason**

Create `frontend-app/src/tb/impersonateStorage.test.ts`:
```ts
import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearImpersonationCaches,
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
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k) },
    setItem: (k, v) => { m.set(k, v) },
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
    clearImpersonationCaches()
    expect(readImpersonationDisplay()).toBeNull()
    expect(readImpersonationPond()).toBeNull()
  })
})
```

Add one test to `frontend-app/src/tb/http.test.ts` (read its tail first to match its helper style, then append):
```ts
it('resetSession cancels an in-flight refresh so stale tokens are not saved', async () => {
  const storage = memStorage()
  storage.setItem(JWT_KEY, 'old-cust-jwt')
  storage.setItem(REFRESH_KEY, 'old-cust-ref')
  let resolveRefresh!: (r: Response) => void
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/auth/token') return new Promise<Response>((res) => { resolveRefresh = res })
    return Promise.resolve(new Response('{}', { status: 401 }))
  })
  const http = createHttp({ fetch: fetchMock as typeof fetch, storage, onAuthLost: () => {} })
  const call = http.get('/api/auth/user')
  await Promise.resolve()
  await Promise.resolve()
  // simulate exiting impersonation while refresh is still in flight
  storage.setItem(JWT_KEY, 'owner-jwt')
  storage.setItem(REFRESH_KEY, 'owner-ref')
  http.resetSession()
  resolveRefresh(new Response(JSON.stringify({ token: 'new-cust-jwt', refreshToken: 'new-cust-ref' }), { status: 200 }))
  await expect(call).rejects.toThrow()
  expect(storage.getItem(JWT_KEY)).toBe('owner-jwt')
  expect(storage.getItem(REFRESH_KEY)).toBe('owner-ref')
})
```

Add one test to `frontend-app/src/tb/auth.test.ts` verifying `onLogout` receives `'logout'` on `auth.logout()` and `'auth_lost'` when `http` loses auth.

- [ ] **Step 2: Run the targeted tests to verify they fail**

Run (from `frontend-app/`):
`npx vitest run src/tb/impersonateStorage.test.ts src/tb/http.test.ts src/tb/auth.test.ts`
Expected: FAIL (`impersonateStorage` module missing, `resetSession` not defined, logout reason missing).

- [ ] **Step 3: Implement `impersonateStorage.ts`, `http.resetSession()`, and `auth` logout reason**

Create `frontend-app/src/tb/impersonateStorage.ts`:
```ts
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
    get length() { return base.length },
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
```

In `frontend-app/src/tb/http.ts`:
- Add `resetSession(): void` to `Http` interface.
- Implement:
```ts
resetSession() {
  sessionEpoch += 1
  refreshing = null
  lostReported = false
},
```

In `frontend-app/src/tb/auth.ts`:
- Export `type LogoutReason = 'logout' | 'auth_lost'`
- Update `Auth.onLogout`: `onLogout(cb: (reason?: LogoutReason) => void): () => void`
- Update `listeners = new Set<(reason?: LogoutReason) => void>()`
- Line 60: `http.subscribeAuthLost(() => listeners.forEach((cb) => cb('auth_lost')))`
- Line 98: `listeners.forEach((cb) => cb('logout'))`

- [ ] **Step 4: Run targeted tests**

Run (from `frontend-app/`):
`npx vitest run src/tb/impersonateStorage.test.ts src/tb/http.test.ts src/tb/auth.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/src/tb/impersonateStorage.ts frontend-app/src/tb/impersonateStorage.test.ts frontend-app/src/tb/http.ts frontend-app/src/tb/http.test.ts frontend-app/src/tb/auth.ts frontend-app/src/tb/auth.test.ts
git commit -m "feat(tb): add sessionStorage impersonation overlay and resetSession"
```

---

### Task 2: `shopAdmin.impersonateUser`, `TbClient` impersonation lifecycle, `browser.ts`, and `fakeTb.ts`

**Files:**
- Modify: `frontend-app/src/tb/shopAdmin.ts:294-306`
- Modify: `frontend-app/src/tb/shopAdmin.test.ts`
- Modify: `frontend-app/src/tb/client.ts:1-96`
- Modify: `frontend-app/src/tb/browser.ts:1-11`
- Modify: `frontend-app/src/test/fakeTb.ts:50-155,204-216,472-475`

**Interfaces:**
- Consumes: `createImpersonateStorage`, `ImpersonationMeta` from Task 1; `Http.resetSession()` from Task 1; `LogoutReason` from Task 1.
- Produces on `TbClient`:
  - `impersonateUser(userId: string): Promise<{ token: string; refreshToken: string }>`
  - `impersonation(): ImpersonationMeta | null`
  - `enterImpersonation(userId: string, meta: Omit<ImpersonationMeta, 'userId'>): Promise<TbUser>`
  - `exitImpersonation(): Promise<TbUser | null>`
- Produces on `TbEnv`: `impersonationStorage?: Storage`
- Produces on `FakeTb`: `impersonationMeta: ImpersonationMeta | null`, `impersonateError: unknown`, `ownerAfterExit: TbUser | null | undefined`, `impersonatedCalls: Array<{ userId: string; meta: Omit<ImpersonationMeta, 'userId'> }>`, `exitCalls: number`, `loseSession(reason?: LogoutReason): void`

- [ ] **Step 1: Write failing tests in `shopAdmin.test.ts` (and verify `client.ts` rollback)**

Add tests to `frontend-app/src/tb/shopAdmin.test.ts`:
- `impersonateUser` calls `GET /api/user/{userId}/token` and returns `{ token, refreshToken }`.
- `impersonateUser` throws `HttpError` when response is `403`, `400`, or missing `token`/`refreshToken`.
- `createTbClient({ ..., impersonationStorage })`:
  - `enterImpersonation` fetches customer token via owner JWT, writes overlay into `impersonationStorage`, resets caches, loads `/api/auth/user` with customer JWT, and returns customer `TbUser`.
  - `enterImpersonation` rolls back overlay and keeps owner JWT untouched when `/api/auth/user` fails with `401`.
  - `enterImpersonation` rejects if already impersonating.
  - `exitImpersonation` clears overlay, does NOT call `/api/auth/logout`, and reloads owner `TbUser` from `localStorage`.
  - `logout()` clears overlay too.

- [ ] **Step 2: Run targeted tests to verify they fail**

Run: `npx vitest run src/tb/shopAdmin.test.ts`
Expected: FAIL (`impersonateUser` / `enterImpersonation` missing).

- [ ] **Step 3: Implement `shopAdmin.impersonateUser`, `TbClient` wiring, `browser.ts`, and `fakeTb.ts`**

In `frontend-app/src/tb/shopAdmin.ts`, add method in returned object:
```ts
async impersonateUser(userId: string): Promise<{ token: string; refreshToken: string }> {
  const res = await http.get<{ token?: unknown; refreshToken?: unknown }>(`/api/user/${encodeURIComponent(userId)}/token`)
  const token = str(res?.token)
  const refreshToken = str(res?.refreshToken)
  if (!token || !refreshToken) throw new HttpError(200, res)
  return { token, refreshToken }
},
```

In `frontend-app/src/tb/client.ts`:
- Add `impersonationStorage?: Storage` to `TbEnv`.
- Wrap storage: `const imp = createImpersonateStorage(env.storage, env.impersonationStorage)`.
- Pass `storage: imp.storage` to `createHttp` and `createAuth`.
- Implement:
```ts
const resetAllCaches = () => {
  shop.resetCache()
  admin.resetCache()
  http.resetSession()
}
```
- Add to returned `TbClient`:
```ts
impersonation: () => imp.read(),
async enterImpersonation(userId, meta) {
  if (imp.read()) throw new Error('already impersonating')
  const pair = await admin.impersonateUser(userId)
  imp.enter({ ...meta, userId }, pair.token, pair.refreshToken)
  resetAllCaches()
  try {
    const customer = await auth.currentUser()
    if (!customer) throw new HttpError(401, 'customer session invalid')
    return customer
  } catch (e) {
    imp.clear()
    imp.clearCaches()
    resetAllCaches()
    throw e
  }
},
async exitImpersonation() {
  imp.clear()
  imp.clearCaches()
  resetAllCaches()
  return auth.currentUser()
},
logout() {
  imp.clear()
  imp.clearCaches()
  auth.logout()
},
```
- Export `type ImpersonationMeta` from `client.ts`.

In `frontend-app/src/tb/browser.ts`:
- Add `impersonationStorage: window.sessionStorage`.

In `frontend-app/src/test/fakeTb.ts`:
- Add `impersonationMeta`, `impersonateError`, `ownerAfterExit`, `impersonatedCalls`, `exitCalls`.
- Default `impersonation: () => fake.impersonationMeta`.
- `impersonateUser`: throws `fake.impersonateError` if set, else returns `{ token: 'mock-tok', refreshToken: 'mock-ref' }`.
- `enterImpersonation(userId, meta)`: throws `fake.impersonateError` if set; saves `ownerBackup = fake.user`, sets `fake.impersonationMeta = { ...meta, userId }`, calls `setImpersonatingSession(true)`, sets `fake.user` to matching customer user (or `{ ...CUSTOMER, id: userId, email: meta.email, firstName: meta.label, customerId: meta.customerId }`), pushes `{ userId, meta }` to `impersonatedCalls`, returns `fake.user`.
- `exitImpersonation()`: increments `exitCalls`, clears `fake.impersonationMeta = null`, calls `setImpersonatingSession(false)`, restores `fake.user = fake.ownerAfterExit !== undefined ? fake.ownerAfterExit : ownerBackup`, returns `fake.user`.
- `loseSession(reason = 'auth_lost')`: invokes `logoutListeners` with `reason` (does NOT wipe `ownerBackup` when `fake.impersonationMeta !== null`!).

- [ ] **Step 4: Run targeted tests**

Run: `npx vitest run src/tb/shopAdmin.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/src/tb/shopAdmin.ts frontend-app/src/tb/shopAdmin.test.ts frontend-app/src/tb/client.ts frontend-app/src/tb/browser.ts frontend-app/src/test/fakeTb.ts
git commit -m "feat(tb): add impersonation lifecycle methods and fakeTb support"
```

---

### Task 3: Isolate `useDisplay`, `usePonds`, and track dirty forms in `unsaved.tsx` (Grilling 1A, 3A, 8A)

**Files:**
- Modify: `frontend-app/src/settings/useDisplay.tsx:32-56,68-115,142-152`
- Modify: `frontend-app/src/settings/useDisplay.test.tsx`
- Modify: `frontend-app/src/pond/usePonds.ts:98-120`
- Modify: `frontend-app/src/app/unsaved.tsx:1-68`

**Interfaces:**
- Consumes: `isImpersonatingSession`, `readImpersonationDisplay`, `writeImpersonationDisplay`, `readImpersonationPond`, `writeImpersonationPond`, `clearImpersonationPond` from Task 1.
- Produces in `src/app/unsaved.tsx`: `export function hasUnsavedChanges(): boolean`
- Also modify `frontend-app/src/app/routes.tsx:133-148`: add `key={impersonation ? \`imp:\${impersonation.userId}\` : \`own:\${user?.id ?? ''}\`}` to `<DisplayProvider>` inside `RequireSession` so switching into/out of impersonation always remounts `DisplayProvider` cleanly with fresh `display`, `onboardedAt`, `latest`, and `sessionGen`!

- [ ] **Step 1: Write failing tests in `useDisplay.test.tsx`**

Add tests confirming:
- When `tb.impersonation() !== null`, `DisplayProvider` does NOT read/write `localStorage['fp.display']` (owner's saved theme stays untouched), reads/writes `sessionStorage['fp.imp.display']`, and still saves changes to `tb.saveUserSettings({ fishpump })`.

- [ ] **Step 2: Run targeted test to verify it fails**

Run: `npx vitest run src/settings/useDisplay.test.tsx`
Expected: FAIL (`localStorage['fp.display']` gets overwritten).

- [ ] **Step 3: Update `useDisplay.tsx`, `usePonds.ts`, and `unsaved.tsx`**

In `frontend-app/src/settings/useDisplay.tsx`:
- Add local helpers `readScopedCache(imp: boolean)` and `writeScopedCache(d: Display, imp: boolean)`:
  - If `imp` is `true`: read/write via `readImpersonationDisplay()` / `writeImpersonationDisplay(JSON.stringify(d))` (never touch `localStorage`).
  - If `imp` is `false`: read/write via `readCache()` / `writeCache(d)`.
- In `DisplayProvider`: compute `const imp = tb.impersonation() !== null` (use a ref `impRef` kept synced with `imp`!), initialize `useState<Display>(() => readScopedCache(imp))`, and use `writeScopedCache(d, impRef.current)` in both the `q.data` sync effect and `save()`.

In `frontend-app/src/pond/usePonds.ts`:
- `rememberPond(id)`: if `isImpersonatingSession()` call `writeImpersonationPond(id)`; else `localStorage.setItem(LAST_POND_KEY, id)`.
- `lastPond()`: if `isImpersonatingSession()` return `readImpersonationPond()`; else `localStorage.getItem(LAST_POND_KEY)`.
- `clearLastPond()`: if `isImpersonatingSession()` call `clearImpersonationPond()`; else `localStorage.removeItem(LAST_POND_KEY)`.

In `frontend-app/src/app/unsaved.tsx`:
- Add module-level counter `let dirtyCount = 0`.
- Export `hasUnsavedChanges = () => dirtyCount > 0`.
- Inside `useUnsavedGuard`:
```ts
useEffect(() => {
  if (!dirty) return
  dirtyCount += 1
  return () => {
    dirtyCount = Math.max(0, dirtyCount - 1)
  }
}, [dirty])
```
(No extra `useBlocker` added.)

- [ ] **Step 4: Run targeted tests**

Run: `npx vitest run src/settings/useDisplay.test.tsx src/pond/commands.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/src/settings/useDisplay.tsx frontend-app/src/settings/useDisplay.test.tsx frontend-app/src/pond/usePonds.ts frontend-app/src/app/unsaved.tsx
git commit -m "feat: isolate display/pond caches during impersonation and track dirty forms"
```

---

### Task 4: `SessionProvider` impersonation flow, `HomeRedirect`, `LoginScreen` notice, and `ShopF` toast (Grilling 1A, 4A, 7A)

**Files:**
- Modify: `frontend-app/src/app/session.tsx`
- Create: `frontend-app/src/app/session.test.tsx`
- Modify: `frontend-app/src/app/routes.tsx:182-216`
- Modify: `frontend-app/src/screens/login/LoginScreen.tsx:25-34,175-189`
- Modify: `frontend-app/src/app/shells/ShopF.tsx:1,65-87`

**Interfaces:**
- Consumes: `TbClient.impersonation`, `enterImpersonation`, `exitImpersonation`, `ImpersonationMeta` (Task 2); `clearImpersonationCaches`, `setImpersonatingSession` (Task 1); `safeShopBack` (existing `src/app/safeFrom.ts`).
- Produces in `src/app/session.tsx`:
  - `impersonation: ImpersonationMeta | null`
  - `impersonationNotice: string | null`
  - `clearImpersonationNotice(): void`
  - `loginNotice: string | null`
  - `clearLoginNotice(): void`
  - `startImpersonation(userId: string, meta: Omit<ImpersonationMeta, 'userId'>): Promise<{ ok: true; user: TbUser } | { ok: false; error: unknown }>`
  - `stopImpersonation(opts?: { notice?: string; navigateBack?: boolean }): Promise<{ ok: boolean; returnTo: string }>`

- [ ] **Step 1: Write failing tests in `frontend-app/src/app/session.test.tsx`**

Test:
1. `startImpersonation` switches `user`/`role` to customer, sets `impersonation`, clears query cache, and preserves `localStorage['fp.display']` and `localStorage['fp.pond']`.
2. `startImpersonation` returns `{ ok: false, error }` and leaves owner signed in when `tb.enterImpersonation` throws.
3. `stopImpersonation` restores owner user/role, returns `{ ok: true, returnTo }`, clears overlay, and preserves `localStorage['fp.display']`.
4. `stopImpersonation` when owner session expired (`ownerAfterExit: null`) sets `status: 'signedOut'`, `loginNotice: 'เซสชันเจ้าของหมดอายุ กรุณาเข้าสู่ระบบใหม่'`, and returns `{ ok: false, returnTo }`.
5. `tb.loseSession('auth_lost')` while impersonating restores owner session with `impersonationNotice: 'เซสชันลูกค้าหมดอายุ กลับหน้าร้านแล้ว'` instead of going `'signedOut'`.
6. `signOut()` while impersonating delegates to `stopImpersonation()` and does NOT call `tb.logout()`.

- [ ] **Step 2: Run targeted test to verify it fails**

Run: `npx vitest run src/app/session.test.tsx`
Expected: FAIL (`startImpersonation` / `impersonation` not defined).

- [ ] **Step 3: Implement `session.tsx`, `routes.tsx`, `LoginScreen.tsx`, and `ShopF.tsx`**

In `frontend-app/src/app/session.tsx`:
- Add `clearAppCaches({ preserveLocal }: { preserveLocal: boolean })`:
```ts
const clearAppCaches = useCallback((opts: { preserveLocal: boolean }) => {
  void qc.cancelQueries()
  qc.clear()
  resetJobs()
  resetCommandWaits()
  resetPondCache()
  clearGraphPrefs()
  clearAddPondDraft()
  clearImpersonationCaches()
  if (!opts.preserveLocal) {
    clearDisplayCache()
    clearLastPond()
  }
}, [qc])
```
- Sync initial `impersonation` state via `useState<ImpersonationMeta | null>(() => tb.impersonation())` and sync `setImpersonatingSession(impersonation !== null)`.
- In initial `tb.currentUser()` effect, also sync `setImpersonation(tb.impersonation())` and `setImpersonatingSession(tb.impersonation() !== null)`.
- Define `stopImpersonation`:
```ts
const navigate = useNavigate()
const stopImpersonation = useCallback(async (opts?: { notice?: string; navigateBack?: boolean }): Promise<{ ok: boolean; returnTo: string }> => {
  const currentMeta = tb.impersonation() ?? impersonationRef.current
  const returnTo = safeShopBack({ backTo: currentMeta?.returnTo })
  const owner = await tb.exitImpersonation()
  setImpersonation(null)
  setImpersonatingSession(false)
  clearAppCaches({ preserveLocal: true })
  if (owner) {
    setUserState(owner)
    setStatus('signedIn')
    if (opts?.notice) setImpersonationNotice(opts.notice)
    if (opts?.navigateBack) navigate(returnTo, { replace: true })
    return { ok: true, returnTo }
  }
  setUserState(null)
  setFresh(false)
  setLoginNotice('เซสชันเจ้าของหมดอายุ กรุณาเข้าสู่ระบบใหม่')
  setStatus('signedOut')
  return { ok: false, returnTo }
}, [tb, clearAppCaches, navigate])
```
- Define `startImpersonation`:
```ts
const startImpersonation = useCallback(async (userId: string, meta: Omit<ImpersonationMeta, 'userId'>) => {
  try {
    const customer = await tb.enterImpersonation(userId, meta)
    const activeMeta = tb.impersonation() ?? { ...meta, userId }
    setImpersonation(activeMeta)
    setImpersonatingSession(true)
    setImpersonationNotice(null)
    setLoginNotice(null)
    clearAppCaches({ preserveLocal: true })
    setUserState(customer)
    setFresh(false)
    setStatus('signedIn')
    return { ok: true as const, user: customer }
  } catch (error) {
    return { ok: false as const, error }
  }
}, [tb, clearAppCaches])
```
- Update `tb.onLogout((reason) => ...)`:
  - If `reason === 'auth_lost' && (tb.impersonation() !== null || impersonationRef.current !== null)`:
    call `void stopImpersonation({ notice: 'เซสชันลูกค้าหมดอายุ กลับหน้าร้านแล้ว', navigateBack: true })` and return early.
  - Otherwise clear `impersonation`, `setImpersonatingSession(false)`, run `clearAppCaches({ preserveLocal: false })`, and sign out as before.
- Update `signOut()`: if `impersonationRef.current !== null`, call `void stopImpersonation()` and return; otherwise call `tb.logout()`.
- Note: use `useRef` for `impersonationRef` kept in sync on every change so callbacks always see current state without stale closures.

In `frontend-app/src/app/routes.tsx`:
- `RequireSession`: pass `key={impersonation ? \`imp:\${impersonation.userId}\` : \`own:\${user?.id ?? ''}\`}` to `<DisplayProvider>` so entering/exiting impersonation always remounts `DisplayProvider` cleanly.
- `HomeRedirect`: read `impersonation` from `useSession()`. If `role === 'customer' && !impersonation`, check `needsOnboarding`; else skip `/start` and redirect directly to `homeOf(role)`.
- `LoginRoute`: pass `notice={s.loginNotice}` to `LoginScreen`, and call `s.clearLoginNotice()` inside `onSignedIn`.

In `frontend-app/src/screens/login/LoginScreen.tsx`:
- Add optional prop `notice?: string | null`.
- Render `{notice && !banner && <Banner>{notice}</Banner>}` inside both `view === 'welcome'` (above button) and `view === 'login'` (above fields).

In `frontend-app/src/app/shells/ShopF.tsx`:
- Add `import { useEffect } from 'react'` and `import { useToast } from '@/ui/Toast'`.
- Add `<ImpersonationNoticeToast />` child rendered inside `<ShellProvider>` in `ShopFReady`:
```tsx
function ImpersonationNoticeToast() {
  const { impersonationNotice, clearImpersonationNotice } = useSession()
  const toast = useToast()
  useEffect(() => {
    if (!impersonationNotice) return
    toast.show(impersonationNotice, { level: 'warn' })
    clearImpersonationNotice()
  }, [impersonationNotice, clearImpersonationNotice, toast])
  return null
}
```

- [ ] **Step 4: Run targeted tests**

Run: `npx vitest run src/app/session.test.tsx src/app/shells/ShopF.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/src/app/session.tsx frontend-app/src/app/session.test.tsx frontend-app/src/app/routes.tsx frontend-app/src/screens/login/LoginScreen.tsx frontend-app/src/app/shells/ShopF.tsx
git commit -m "feat(session): support customer impersonation lifecycle, auth_lost recovery, and notices"
```

---

### Task 5: `ImpersonationBar`, CSS, `CustomerF`, `SettingsScreen`, `PasswordPanel`, `PondIndex`, `GraphScreen` (Grilling 6B, 8A)

**Files:**
- Create: `frontend-app/src/app/ImpersonationBar.tsx`
- Create: `frontend-app/src/app/ImpersonationBar.test.tsx`
- Modify: `frontend-app/src/styles/f/shell.css:1-30`
- Modify: `frontend-app/src/styles/f/chart.css:175-183`
- Modify: `frontend-app/src/app/shells/CustomerF.tsx:98-111`
- Modify: `frontend-app/src/screens/settings/SettingsScreen.tsx:95-145,189-245`
- Modify: `frontend-app/src/screens/settings/PasswordPanel.tsx:96-102`
- Modify: `frontend-app/src/screens/pond/PondIndex.tsx:34-52`
- Modify: `frontend-app/src/screens/graph/GraphScreen.tsx:51,89-107`

**Interfaces:**
- Consumes: `useSession` (Task 4), `hasUnsavedChanges` (Task 3), `safeShopBack` (existing).
- Produces in `src/app/ImpersonationBar.tsx`:
  - `export function useExitImpersonation(): { busy: boolean; requestExit: () => void; dialog: ReactNode }`
  - `export function ImpersonationBar(): ReactNode`

- [ ] **Step 1: Write failing tests in `frontend-app/src/app/ImpersonationBar.test.tsx`**

Test:
- Renders nothing when `impersonation === null`.
- Renders `กำลังเข้าใช้งานในนาม คุณสมชาย (somchai@gmail.com)` on desk and `ในนาม คุณสมชาย` on phone with button `กลับหน้าร้าน`.
- Clicking `กลับหน้าร้าน` when clean calls `stopImpersonation` and navigates to `returnTo`.
- Clicking `กลับหน้าร้าน` while a `useUnsavedGuard(true, ...)` form is mounted opens the confirm dialog (`มีค่าที่ยังไม่ได้บันทึก ต้องการทิ้งที่แก้และกลับหน้าร้านไหม?`); clicking `แก้ต่อ` stays; clicking `ทิ้งที่แก้และกลับหน้าร้าน` calls `stopImpersonation` and navigates to `returnTo`.
- `SettingsScreen` hides `เปลี่ยนรหัสผ่าน` and shows `กลับหน้าร้าน` (both phone and desk) when impersonating.
- `PasswordScreen` renders the info note instead of the password form when impersonating.
- `PondIndex` (`NoPond`) and `GraphScreen` (0 ponds) show `กลับหน้าร้าน` instead of `ออกจากระบบ` when impersonating.
- Zero `vitest-axe` violations on `ImpersonationBar` across phone/desk and light/dark themes.

- [ ] **Step 2: Run targeted test to verify it fails**

Run: `npx vitest run src/app/ImpersonationBar.test.tsx`
Expected: FAIL (`ImpersonationBar` not defined).

- [ ] **Step 3: Implement `ImpersonationBar.tsx`, CSS, and screen integrations**

Create `frontend-app/src/app/ImpersonationBar.tsx`:
```tsx
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useLayout } from '@/app/layout'
import { safeShopBack } from '@/app/safeFrom'
import { useSession } from '@/app/session'
import { hasUnsavedChanges } from '@/app/unsaved'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/Dialog'
import { Icon } from '@/ui/Icon'

export function useExitImpersonation(): { busy: boolean; requestExit: () => void; dialog: ReactNode } {
  const { impersonation, stopImpersonation } = useSession()
  const navigate = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const performExit = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await stopImpersonation()
      setConfirmOpen(false)
      if (res.ok) navigate(safeShopBack({ backTo: res.returnTo }), { replace: true })
    } finally {
      setBusy(false)
    }
  }

  const requestExit = () => {
    if (!impersonation || busy) return
    if (hasUnsavedChanges()) {
      setConfirmOpen(true)
      return
    }
    void performExit()
  }

  const dialog = (
    <Dialog
      open={confirmOpen}
      title="มีค่าที่ยังไม่ได้บันทึก"
      detail="มีค่าที่ยังไม่ได้บันทึก ต้องการทิ้งที่แก้และกลับหน้าร้านไหม?"
      tone="warn"
      confirm={{ label: 'ทิ้งที่แก้และกลับหน้าร้าน', variant: 'danger', busy, onClick: () => void performExit() }}
      cancel={{ label: 'แก้ต่อ', disabled: busy, onClick: () => setConfirmOpen(false) }}
    />
  )

  return { busy, requestExit, dialog }
}

export function ImpersonationBar(): ReactNode {
  const { impersonation } = useSession()
  const layout = useLayout()
  const exit = useExitImpersonation()
  if (!impersonation) return null
  const text = layout === 'phone'
    ? `ในนาม ${impersonation.label}`
    : `กำลังเข้าใช้งานในนาม ${impersonation.label} (${impersonation.email})`
  return (
    <>
      <div className="imp-bar" role="region" aria-label="โหมดเข้าใช้งานในนามลูกค้า">
        <span className="imp-msg">
          <Icon name="user" size={18} style="line" />
          <span className="imp-txt">{text}</span>
        </span>
        <Button variant="secondary" size="sm" busy={exit.busy} onClick={exit.requestExit}>
          กลับหน้าร้าน
        </Button>
      </div>
      {exit.dialog}
    </>
  )
}
```

In `frontend-app/src/styles/f/shell.css` (using existing tokens only — zero `#hex`/`rgb`/`rgba`/`hsl`):
```css
/* Impersonation top bar wrapping customer AppShell */
.f .imp-wrap {
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}
.f .imp-wrap .shell { flex: 1; min-height: 0; height: auto; }
.f .imp-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  flex: none;
  padding: .375rem .75rem;
  padding-top: max(env(safe-area-inset-top, 0px), .375rem);
  background: var(--warn-bg);
  color: var(--warn);
  border-bottom: 1px solid var(--line);
  font-size: var(--fs-cap);
  font-weight: 600;
}
.f .imp-msg { display: flex; align-items: center; gap: .5rem; min-width: 0; }
.f .imp-txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.f .imp-bar .btn { flex: none; min-height: 2.75rem; }
.f.fd .imp-bar { padding: .375rem 1.25rem; }
.f.fd .imp-bar .btn { min-height: 2.125rem; }
```
In `frontend-app/src/styles/f/chart.css`: add `.f .imp-wrap .gfull { flex: 1; min-height: 0; overflow-y: auto; }` right after `.f .gfull { ... }`.

In `frontend-app/src/app/shells/CustomerF.tsx`:
- Wrap `<ShellProvider ...><Outlet /></ShellProvider>` in `<div className="imp-wrap"><ImpersonationBar />...</div>` when `impersonation !== null` (keeps DOM identical when not impersonating).

In `frontend-app/src/screens/settings/SettingsScreen.tsx`:
- Read `impersonation` from `useSession()` and `const exit = useExitImpersonation()`.
- Hide the `เปลี่ยนรหัสผ่าน` card (desk) and row (phone) when `impersonation !== null`.
- When `impersonation !== null`, render `กลับหน้าร้าน` (`icon="back"`, `onClick={exit.requestExit}`, `detail={impersonation.email}`) instead of `ออกจากระบบ`, and render `{exit.dialog}`.

In `frontend-app/src/screens/settings/PasswordPanel.tsx`:
- In `PasswordScreen`, check `const { impersonation } = useSession()`. If `impersonation`, render `<Note level="info">เปลี่ยนรหัสผ่านลูกค้าจากโหมดนี้ไม่ได้ ให้ลูกค้าเปลี่ยนเองหรือส่งลิงก์ตั้งรหัสใหม่จากหน้ารายละเอียดลูกค้า</Note>` and `<Button variant="secondary" onClick={() => navigate(backTo)}>กลับ</Button>`.

In `frontend-app/src/screens/pond/PondIndex.tsx` (`NoPond`):
- When `impersonation !== null`, show `กลับหน้าร้าน` (`icon="back"`, `onClick={exit.requestExit}`) + `{exit.dialog}` instead of `ออกจากระบบ`.

In `frontend-app/src/screens/graph/GraphScreen.tsx` (`!pond`):
- When `impersonation !== null`, show `กลับหน้าร้าน` (`icon="back"`, `onClick={exit.requestExit}`) in both header `actions` and `Empty` `action` + `{exit.dialog}` instead of `ออกจากระบบ`.

- [ ] **Step 4: Run targeted tests**

Run: `npx vitest run src/app/ImpersonationBar.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/pond/chrome.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/src/app/ImpersonationBar.tsx frontend-app/src/app/ImpersonationBar.test.tsx frontend-app/src/styles/f/shell.css frontend-app/src/styles/f/chart.css frontend-app/src/app/shells/CustomerF.tsx frontend-app/src/screens/settings/SettingsScreen.tsx frontend-app/src/screens/settings/PasswordPanel.tsx frontend-app/src/screens/pond/PondIndex.tsx frontend-app/src/screens/graph/GraphScreen.tsx
git commit -m "feat(ui): add ImpersonationBar and adapt exit/password UI while impersonating"
```

---

### Task 6: Shop entry points (`impersonateError.ts`, `CustomerDetailPanel.tsx`, `ShopPondScreen.tsx`)

**Files:**
- Create: `frontend-app/src/screens/shop/impersonateError.ts`
- Modify: `frontend-app/src/screens/shop/CustomerDetailPanel.tsx:148-215,291-350`
- Modify: `frontend-app/src/screens/shop/ShopPondScreen.tsx:278-325,485-496,561-615,692-754`
- Modify: `frontend-app/src/screens/shop/customers.test.tsx`
- Modify: `frontend-app/src/screens/shop/shopPond.test.tsx`

**Interfaces:**
- Consumes: `useSession().startImpersonation` (Task 4), `primaryUserOf` (existing export in `CustomerDetailPanel.tsx`), `qk.customerUsers`, `HttpError` from `@/tb/http`, `failText` from `@/shop/failText`.
- Produces: `export function impersonateErrorText(e: unknown): string`.

- [ ] **Step 1: Write failing tests in `customers.test.tsx` and `shopPond.test.tsx`**

In `customers.test.tsx`:
- Activated customer with 1 pond → shows `เข้าใช้งานในนามลูกค้า`; clicking calls `startImpersonation` with `returnTo: '/shop/customers/c1'` and navigates to `/pond/d1`.
- Activated customer with 0 or 2+ ponds → clicking navigates to `/pond`.
- Activated customer → shows SMTP note `การส่งลิงก์ตั้งรหัสใหม่ต้องเปิดระบบอีเมล (SMTP) บนเซิร์ฟเวอร์ก่อน`.
- Waiting customer (`!activated`) → does NOT show enabled `เข้าใช้งานในนามลูกค้า` button; shows note `ลูกค้าต้องเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้`.
- `403` error → shows note mentioning `security.user_token_access_enabled`; `400` error → shows `บัญชีลูกค้านี้ยังไม่ได้เปิดใช้งานหรือถูกปิดอยู่`.

In `shopPond.test.tsx`:
- Assigned pond with activated customer user → replaces `ดูแบบที่ลูกค้าเห็น` with `เข้าใช้งานในนามลูกค้า` (phone & desk); clicking enters impersonation with `returnTo: '/shop/pond/d1'` and navigates to `/pond/d1`.
- Unassigned pond or pond whose customer has no activated user → falls back to `ดูแบบที่ลูกค้าเห็น` (`/pond/d1?preview=1`) with detail `ยังไม่มีบัญชีลูกค้าที่เปิดใช้งาน — ดูได้อย่างเดียว`.
- Loading `customerUsers` → button is disabled (does not flash fallback link).
- `startImpersonation` failure → shows toast with `impersonateErrorText(e)` and stays on `/shop/pond/d1`.

- [ ] **Step 2: Run targeted tests to verify they fail**

Run: `npx vitest run src/screens/shop/customers.test.tsx src/screens/shop/shopPond.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `impersonateError.ts`, `CustomerDetailPanel.tsx`, and `ShopPondScreen.tsx`**

Create `frontend-app/src/screens/shop/impersonateError.ts`:
```ts
import { failText } from '@/shop/failText'
import { HttpError } from '@/tb/http'

export function impersonateErrorText(e: unknown): string {
  if (e instanceof HttpError) {
    if (e.status === 403) {
      return 'เซิร์ฟเวอร์ไม่อนุญาตให้เข้าใช้งานในนามลูกค้า (ตรวจสอบการตั้งค่า ThingsBoard: security.user_token_access_enabled)'
    }
    if (e.status === 400 || e.status === 401) {
      return 'บัญชีลูกค้านี้ยังไม่ได้เปิดใช้งานหรือถูกปิดอยู่'
    }
  }
  return `เข้าใช้งานในนามลูกค้าไม่สำเร็จ ${failText(e)}`
}
```

In `frontend-app/src/screens/shop/CustomerDetailPanel.tsx`:
- Add `impBusy` & `impError` state, `const { startImpersonation } = useSession()`.
- Handler:
```ts
const handleImpersonate = async () => {
  if (!activeUser || impBusy) return
  setImpBusy(true)
  setImpError(null)
  try {
    const res = await startImpersonation(activeUser.id, {
      customerId: customer.id,
      label: customer.title,
      email: activeUser.email,
      returnTo: `/shop/customers/${customer.id}`,
    })
    if (res.ok) {
      navigate(ponds.length === 1 ? `/pond/${ponds[0].id}` : '/pond')
    } else {
      setImpError(impersonateErrorText(res.error))
    }
  } finally {
    setImpBusy(false)
  }
}
```
- Render `<Button variant="primary" icon="user" busy={impBusy} busyText="กำลังเข้าสู่บัญชีลูกค้า…" onClick={() => void handleImpersonate()}>เข้าใช้งานในนามลูกค้า</Button>` in `.shop-cust-acts` when `activeUser` exists.
- Below `.shop-cust-acts`:
  - If `activeUser`: `<p className="shop-cap">การส่งลิงก์ตั้งรหัสใหม่ต้องเปิดระบบอีเมล (SMTP) บนเซิร์ฟเวอร์ก่อน</p>`
  - If `waitingOwner`: `<p className="shop-cap">ลูกค้าต้องเปิดลิงก์เชิญตั้งรหัสผ่านก่อนจึงจะเข้าใช้งานในนามลูกค้าได้</p>`
  - If `impError`: `<Note level="bad">{impError}</Note>`

In `frontend-app/src/screens/shop/ShopPondScreen.tsx`:
- In `ShopPondScreen`, query `customerUsers` when `pond.customerId` is set:
```ts
const usersQ = useQuery({
  queryKey: qk.customerUsers(pond?.customerId ?? ''),
  queryFn: () => tb.customerUsers(pond!.customerId!),
  enabled: !!pond?.customerId,
  staleTime: STALE_TIME.static,
})
const picked = pond?.customerId ? primaryUserOf(usersQ.data ?? null) : null
const targetUser = picked?.activated ? picked : null
const usersLoading = !!pond?.customerId && usersQ.isPending
```
- Pass `{ targetUser, usersLoading }` into `PondLoadedGate` → `ShopPondBody` → `OverviewTab`.
- On both phone list row (`OverviewTab`) and desktop header (`ShopPondBody`):
  - If `targetUser`: render button `เข้าใช้งานในนามลูกค้า` (`icon="user"`, `busy={impBusy}`, `busyText="กำลังเข้าสู่บัญชีลูกค้า…"`) calling `startImpersonation(targetUser.id, { customerId: pond.customerId!, label: pond.customerTitle ?? targetUser.email, email: targetUser.email, returnTo: '/shop/pond/' + pond.id })` → on success `navigate('/pond/' + pond.id)`, on failure `toast.show(impersonateErrorText(res.error), { level: 'bad' })`.
  - Else if `usersLoading`: render disabled button `เข้าใช้งานในนามลูกค้า` (`disabled`).
  - Else: render `<Link to={`/pond/${pond.id}?preview=1`}>` labeled `ดูแบบที่ลูกค้าเห็น` with detail `ยังไม่มีบัญชีลูกค้าที่เปิดใช้งาน — ดูได้อย่างเดียว`.

- [ ] **Step 4: Run targeted tests**

Run: `npx vitest run src/screens/shop/customers.test.tsx src/screens/shop/shopPond.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/src/screens/shop/impersonateError.ts frontend-app/src/screens/shop/CustomerDetailPanel.tsx frontend-app/src/screens/shop/ShopPondScreen.tsx frontend-app/src/screens/shop/customers.test.tsx frontend-app/src/screens/shop/shopPond.test.tsx
git commit -m "feat(shop): add customer impersonation entry points and fallback preview"
```

---

### Task 7: In-mode safety warnings in `AlertDetailScreen`, `AlertsFeedTab`, and `TelegramLinkScreen` (Grilling 2A, 9A)

**Files:**
- Modify: `frontend-app/src/screens/alerts/AlertDetailScreen.tsx:98-115,211-227`
- Modify: `frontend-app/src/screens/alerts/AlertsFeedTab.tsx:54-88,250-260,411-418`
- Modify: `frontend-app/src/screens/alerts/TelegramLinkScreen.tsx:1-50`
- Modify: `frontend-app/src/screens/alerts/alerts.test.tsx`

**Interfaces:**
- Consumes: `useSession().impersonation` (Task 4), `<Dialog>`, `<Note>`.

- [ ] **Step 1: Write failing tests in `frontend-app/src/screens/alerts/alerts.test.tsx`**

Test:
- `AlertDetailScreen` while impersonating: clicking `รับทราบ` does NOT call `tb.ackAlarm` until confirming `รับทราบในนามลูกค้า` in the dialog (`จะบันทึกชื่อผู้รับทราบเป็น คุณสมชาย`); clicking `ยกเลิก` leaves alarm unacked.
- `AlertsFeedTab` while impersonating: clicking `รับทราบทั้งหมด` opens the same dialog before calling `ackAll`.
- `TelegramLinkScreen` while impersonating: renders `<Note level="warn">` with `กำลังจัดการบัญชีของ คุณสมชาย — ระวังอย่าเชื่อม Telegram ส่วนตัวของคุณเข้าบัญชีลูกค้า`.

- [ ] **Step 2: Run targeted test to verify it fails**

Run: `npx vitest run src/screens/alerts/alerts.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement confirmation dialogs and warning note**

In `AlertDetailScreen.tsx`:
- Read `const { role, impersonation } = useSession()`, add `[confirmAck, setConfirmAck] = useState(false)`.
- `const doAck = async () => { setConfirmAck(false); if (await ack.ack(alarm)) toast.show('รับทราบแล้ว', { level: 'done' }) }`.
- `const onAck = () => { if (impersonation) setConfirmAck(true); else void doAck() }`.
- Render `<Dialog open={confirmAck} title="รับทราบในนามลูกค้า?" detail={\`จะบันทึกชื่อผู้รับทราบเป็น \${impersonation?.label ?? ''}\`} tone="warn" confirm={{ label: 'รับทราบในนามลูกค้า', variant: 'primary', busy: ack.busy === view.id, onClick: () => void doAck() }} cancel={{ label: 'ยกเลิก', onClick: () => setConfirmAck(false) }} />`.

In `AlertsFeedTab.tsx`:
- Read `const { role, impersonation } = useSession()`, add `[confirmAckAll, setConfirmAckAll] = useState(false)`.
- `const onAckAll = () => { if (eligibleRaw.length === 0) return; if (impersonation) setConfirmAckAll(true); else void handleAckAll() }`.
- Wire both phone (line 255) and desk (line 413) buttons to `onAckAll`.
- Render the `<Dialog>` calling `setConfirmAckAll(false)` + `void handleAckAll()`.

In `TelegramLinkScreen.tsx`:
- Read `const { impersonation } = useSession()`.
- Inside `.al-stack.al-narrow`, before the conditional branches, render:
```tsx
{impersonation && (
  <Note level="warn">{`กำลังจัดการบัญชีของ ${impersonation.label} — ระวังอย่าเชื่อม Telegram ส่วนตัวของคุณเข้าบัญชีลูกค้า`}</Note>
)}
```

- [ ] **Step 4: Run targeted tests**

Run: `npx vitest run src/screens/alerts/alerts.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/src/screens/alerts/AlertDetailScreen.tsx frontend-app/src/screens/alerts/AlertsFeedTab.tsx frontend-app/src/screens/alerts/TelegramLinkScreen.tsx frontend-app/src/screens/alerts/alerts.test.tsx
git commit -m "feat(alerts): add impersonation ack confirmations and telegram warning"
```

---

### Task 8: `mock-tb` endpoint, Living Docs, and Fast Gate verification

**Files:**
- Modify: `frontend-app/e2e/mock-tb/server.mjs:1363-1376`
- Modify: `frontend-app/e2e/mock-tb/server.test.mjs`
- Modify: `docs/frontend/map.md`
- Modify: `docs/frontend/history.md`

**Interfaces:**
- Produces in `e2e/mock-tb/server.mjs`: `GET /api/user/:userId/token` inside `shopApi` (requires `TENANT_ADMIN` → `403` for customers; `404` if missing; `400` if `u.activated === false`; `200` returning `issue(u)`).

- [ ] **Step 1: Write failing test in `frontend-app/e2e/mock-tb/server.test.mjs`**

Add test asserting:
- Owner calls `GET /api/user/:customerId/token` → `200` with `{ token, refreshToken }`, and that token succeeds on `GET /api/auth/user` returning the customer user.
- Customer calls `GET /api/user/:customerId/token` → `403`.
- Owner calls unknown id → `404`.
- Owner calls unactivated user id → `400`.

- [ ] **Step 2: Run mock-tb test to verify it fails**

Run (from `frontend-app/`): `node --test e2e/mock-tb/server.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Add `GET /api/user/:userId/token` to `mock-tb/server.mjs` and update Living Docs**

In `frontend-app/e2e/mock-tb/server.mjs`, right before `['GET', /^\/api\/user\/([^/]+)$/, ...]`:
```js
['GET', /^\/api\/user\/([^/]+)\/token$/, ([, id]) => {
  const target = allUsers().find((x) => x.id === id)
  if (!target) return tbError(res, 404, "User with requested id wasn't found!", 31)
  if (target.activated === false) return tbError(res, 400, 'User is not activated!', 31)
  return send(res, 200, issue(target))
}],
```

Update `docs/frontend/map.md`: mention `impersonateStorage.ts`, `ImpersonationBar.tsx`, and `impersonateError.ts` in the module table + quick lookup table.
Update `docs/frontend/history.md`: prepend a `[2026-12-24] Product/UX · โหมดเจ้าของธุรกิจเข้าใช้งานในนามลูกค้า` ADR entry summarizing Q1–Q4 + Grilling 1A–9A and linking `2026-12-24-owner-customer-impersonation-design.md`.

- [ ] **Step 4: Run Full Fast Gate (from `frontend-app/`)**

Run sequentially:
1. `node --test e2e/mock-tb/server.test.mjs`
2. `npm run typecheck`
3. `npm run lint`
4. `npm run guard`
5. `npx vitest run src/tb/impersonateStorage.test.ts src/tb/http.test.ts src/tb/auth.test.ts src/tb/shopAdmin.test.ts src/settings/useDisplay.test.tsx src/app/session.test.tsx src/app/ImpersonationBar.test.tsx src/app/shells/ShopF.test.tsx src/screens/settings/settingsHub.test.tsx src/screens/pond/chrome.test.tsx src/screens/shop/customers.test.tsx src/screens/shop/shopPond.test.tsx src/screens/alerts/alerts.test.tsx`
6. `npm run build`
7. `npm run size`

Expected: All pass with 0 errors and bundle within budget (`< 250 KB` gzip).

- [ ] **Step 5: Commit**

```bash
git add -- frontend-app/e2e/mock-tb/server.mjs frontend-app/e2e/mock-tb/server.test.mjs docs/frontend/map.md docs/frontend/history.md
git commit -m "feat(mock-tb): add user token endpoint and update living docs"
```

---

## Optional Slow / Deep Checks (Offer after completion — do NOT auto-run)

- Targeted Playwright E2E (`npx playwright test e2e/shop.spec.ts`)
- Full Vitest (`npm test`)
- Full Playwright E2E (`npx playwright test --grep-invert zz-shots`)
- Design Look Check (`opendesign-look-check`, `390x844` & `1440x900`, light & dark)
- Live server check on `192.168.1.51`: verify ThingsBoard CE 4.3.1 has `security.user_token_access_enabled=true`
