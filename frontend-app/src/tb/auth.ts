import { AuthLostError, HttpError, type Http } from './http'
import { phoneFromAttr, phoneToAttr } from './phoneAttr'
import { JWT_KEY, NULL_ID, REFRESH_KEY, type TbUser } from './types'

export type LoginErrorKind = 'bad_credentials' | 'locked' | 'network' | 'server'
export type LogoutReason = 'logout' | 'auth_lost'

export class LoginError extends Error {
  kind: LoginErrorKind
  constructor(kind: LoginErrorKind) {
    super(kind)
    this.kind = kind
  }
}

export interface Auth {
  login(email: string, password: string): Promise<TbUser>
  logout(): void
  /** null when signed out; rejects when ThingsBoard cannot be reached */
  currentUser(): Promise<TbUser | null>
  requestReset(email: string): Promise<void>
  activate(token: string, password: string): Promise<TbUser>
  resetPassword(token: string, password: string): Promise<TbUser>
  changePassword(current: string, next: string): Promise<'ok' | 'wrong_current' | 'rejected' | 'network'>
  savePhone(phone: string | null): Promise<TbUser>
  passwordPolicy(): Promise<{ minimumLength: number }>
  /** called on logout and when the session is lost */
  onLogout(cb: (reason?: LogoutReason) => void): () => void
}

interface RawUser {
  id?: { id?: string }
  email?: string
  authority?: TbUser['authority']
  customerId?: { id?: string } | null
  tenantId?: { id?: string } | null
  firstName?: string | null
  phone?: unknown
  additionalInfo?: { fishpump_role?: unknown } | null
}

export function toUser(raw: RawUser): TbUser {
  const cid = raw.customerId?.id ?? null
  const role = raw.additionalInfo?.fishpump_role
  return {
    id: raw.id?.id ?? '',
    email: raw.email ?? '',
    authority: raw.authority ?? 'CUSTOMER_USER',
    customerId: cid && cid !== NULL_ID ? cid : null,
    firstName: raw.firstName ?? null,
    phone: phoneFromAttr(raw.phone),
    tenantId: raw.tenantId?.id ?? '',
    fishpumpRole: role === 'owner' || role === 'technician' || role === 'family' ? role : null,
  }
}

type TokenPair = { token?: string; refreshToken?: string }

export function createAuth(http: Http, storage: Storage): Auth {
  const listeners = new Set<(reason?: LogoutReason) => void>()
  http.subscribeAuthLost(() => listeners.forEach((cb) => cb('auth_lost')))

  const loadUser = async () => toUser(await http.get<RawUser>('/api/auth/user'))

  /** store the pair from a login-like call, or throw the matching LoginError */
  const signIn = async (res: { status: number; body: unknown }): Promise<TbUser> => {
    if (res.status === 200) {
      const pair = res.body as TokenPair | null
      if (!pair?.token || !pair.refreshToken) throw new LoginError('server')
      http.setTokens(pair.token, pair.refreshToken)
      try {
        return await loadUser()
      } catch (e) {
        // never leave tokens behind when loading the signed-in user failed
        http.clearTokens()
        if (e instanceof HttpError || e instanceof AuthLostError) throw new LoginError('server')
        throw new LoginError('network')
      }
    }
    if (res.status === 0 || res.status === 408) throw new LoginError('network')
    if (res.status === 401) {
      const msg = String((res.body as { message?: unknown } | null)?.message ?? '')
      throw new LoginError(/locked/i.test(msg) ? 'locked' : 'bad_credentials')
    }
    throw new LoginError(res.status === 400 ? 'bad_credentials' : 'server')
  }

  return {
    async login(email, password) {
      const res = await http.post('/api/auth/login', { username: email, password }, { noAuth: true, timeoutMs: 20_000 })
      return signIn(res)
    },

    logout() {
      if (storage.getItem(JWT_KEY)) {
        void http.post('/api/auth/logout', undefined, { noRefresh: true, timeoutMs: 5000 }).catch(() => {})
      }
      http.clearTokens()
      listeners.forEach((cb) => cb('logout'))
    },

    async currentUser() {
      if (!storage.getItem(JWT_KEY) && !storage.getItem(REFRESH_KEY)) return null
      try {
        return await loadUser()
      } catch (e) {
        // only a gone session is "signed out"; a network failure is reported to the caller
        if (e instanceof AuthLostError || (e instanceof HttpError && e.status === 401)) return null
        throw e
      }
    },

    async requestReset(email) {
      await http.post('/api/noauth/resetPasswordByEmail', { email }, { noAuth: true, timeoutMs: 20_000 })
    },

    async activate(token, password) {
      const res = await http.post(
        '/api/noauth/activate?sendActivationMail=false',
        { activateToken: token, password },
        { noAuth: true, timeoutMs: 20_000 },
      )
      return signIn(res)
    },

    async resetPassword(token, password) {
      const res = await http.post(
        '/api/noauth/resetPassword',
        { resetToken: token, password },
        { noAuth: true, timeoutMs: 20_000 },
      )
      return signIn(res)
    },

    async changePassword(current, next) {
      const res = await http.post<TokenPair & { message?: unknown }>(
        '/api/auth/changePassword',
        { currentPassword: current, newPassword: next },
        { timeoutMs: 20_000 },
      )
      if (res.status === 0 || res.status === 408) return 'network'
      if (res.status >= 200 && res.status < 300) {
        // newer ThingsBoard issues a fresh pair after a password change
        if (res.body?.token && res.body.refreshToken) http.setTokens(res.body.token, res.body.refreshToken)
        return 'ok'
      }
      if (res.status === 400) return /current password/i.test(String(res.body?.message ?? '')) ? 'wrong_current' : 'rejected'
      return 'rejected'
    },

    async savePhone(phone) {
      const cur = await http.get<RawUser & Record<string, unknown>>('/api/auth/user')
      const res = await http.post<RawUser>('/api/user', { ...cur, phone: phoneToAttr(phone) }, { timeoutMs: 20_000 })
      if (res.status < 200 || res.status >= 300 || !res.body) throw new HttpError(res.status, res.body)
      return toUser(res.body)
    },

    async passwordPolicy() {
      try {
        const p = await http.get<{ minimumLength?: unknown } | null>('/api/noauth/userPasswordPolicy')
        const n = Number(p?.minimumLength)
        return { minimumLength: Number.isFinite(n) && n > 0 ? n : 6 }
      } catch {
        return { minimumLength: 6 }
      }
    },

    onLogout(cb) {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
  }
}
