import type { AlarmEventPayload, NotifyPersonRole, RuleOwnerKey, TbUserProfile } from './types.js'

const NULL_UUID = '13814000-1dd2-11b2-8080-808080808080'
const MAX_VERIFY_CACHE_MS = 5 * 60_000
const RULE_CACHE_MS = 30_000
const MAX_CACHE_ENTRIES = 1000

interface RawTbUser {
  id?: { id?: string }
  email?: string
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
  authority?: string
  customerId?: { id?: string } | null
  additionalInfo?: Record<string, unknown> | null
}

interface RawPage<T> {
  data?: T[]
  hasNext?: boolean
}

interface RawAlarmRule {
  id?: unknown
  signal?: unknown
  enabled?: unknown
  severity?: unknown
  condition?: unknown
  op?: unknown
  type?: unknown
  range?: unknown
  min?: unknown
  max?: unknown
}

type RawRuleMeta = Record<string, { owner?: string; by?: string }>

function parseAlarmRulesAttr(value: unknown): RawAlarmRule[] {
  let raw: unknown = value
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (raw && !Array.isArray(raw) && typeof raw === 'object') {
    raw = (raw as { alarm_rules?: unknown }).alarm_rules
  }
  return Array.isArray(raw) ? (raw as RawAlarmRule[]) : []
}

function parseRuleMetaAttr(value: unknown): RawRuleMeta {
  let raw: unknown = value
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return {}
    }
  }
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') return {}
  return raw as RawRuleMeta
}

function findRangeRuleId(rules: RawAlarmRule[], signals: string[]): number | null {
  const candidates = rules.filter(
    (r) =>
      typeof r.id === 'number' &&
      Number.isInteger(r.id) &&
      typeof r.signal === 'string' &&
      signals.includes(r.signal) &&
      r.condition === 'outside',
  )
  const hit = candidates.find((r) => r.enabled !== false) ?? candidates[0]
  return typeof hit?.id === 'number' ? hit.id : null
}

function classifyRuleOwner(ruleId: number | null, rules: RawAlarmRule[], meta: RawRuleMeta): RuleOwnerKey {
  if (ruleId === null || !Number.isInteger(ruleId) || ruleId < 1 || ruleId >= 65_000) return 'system'
  if (
    findRangeRuleId(rules, ['pt100_temp_c', 'water_temp_c']) === ruleId ||
    findRangeRuleId(rules, ['water_ph']) === ruleId
  ) {
    return 'range'
  }
  const tag = meta[String(ruleId)]?.owner ?? meta[String(ruleId)]?.by
  if (tag === 'shop' || tag === 'customer') return tag
  if (ruleId <= 12 || ruleId >= 1000) return 'shop'
  return 'customer'
}

export interface ThingsBoardClientOptions {
  tbUrl: string
  serviceUser: string
  servicePassword: string
  fetchFn?: typeof fetch
  nowFn?: () => number
}

function decodeJwtExpMs(jwt: string): number | null {
  const parts = jwt.split('.')
  if (parts.length !== 3) return null
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8')
    const parsed = JSON.parse(json) as { exp?: unknown }
    if (typeof parsed.exp === 'number' && Number.isFinite(parsed.exp)) {
      return parsed.exp * 1000
    }
  } catch {
    return null
  }
  return null
}

export function mapTbRole(
  authority: string | undefined,
  additionalInfo: Record<string, unknown> | null | undefined,
): NotifyPersonRole {
  const fpRole = typeof additionalInfo?.fishpump_role === 'string' ? additionalInfo.fishpump_role : null
  if (authority === 'TENANT_ADMIN') {
    return fpRole === 'technician' ? 'technician' : 'owner'
  }
  return fpRole === 'family' ? 'family' : 'customer'
}

function toProfile(raw: RawTbUser): TbUserProfile | null {
  const id = raw.id?.id
  if (!id) return null
  const firstName = (raw.firstName ?? '').trim()
  const lastName = (raw.lastName ?? '').trim()
  const email = (raw.email ?? '').trim()
  const name = [firstName, lastName].filter(Boolean).join(' ').trim() || email || id
  const extraPhone =
    typeof raw.additionalInfo?.phone === 'string' && raw.additionalInfo.phone.trim()
      ? raw.additionalInfo.phone.trim()
      : null
  const phone = (raw.phone ?? '').trim() || extraPhone
  const cid = raw.customerId?.id && raw.customerId.id !== NULL_UUID ? raw.customerId.id : null
  const authority = raw.authority ?? 'CUSTOMER_USER'

  return {
    id,
    email,
    firstName,
    lastName,
    name,
    phone,
    authority,
    customerId: cid,
    role: mapTbRole(authority, raw.additionalInfo),
  }
}

export class ThingsBoardClient {
  private readonly tbUrl: string
  private readonly serviceUser: string
  private readonly servicePassword: string
  private readonly fetchFn: typeof fetch
  private readonly nowFn: () => number
  private readonly userCache = new Map<string, { profile: TbUserProfile; expiresAt: number }>()
  private readonly ruleCache = new Map<string, { rules: RawAlarmRule[]; meta: RawRuleMeta; expiresAt: number }>()
  private serviceToken: string | null = null
  private serviceTokenExp = 0
  private loginInFlight: Promise<string> | null = null

  constructor(opts: ThingsBoardClientOptions) {
    this.tbUrl = opts.tbUrl.replace(/\/+$/, '')
    this.serviceUser = opts.serviceUser
    this.servicePassword = opts.servicePassword
    this.fetchFn = opts.fetchFn ?? fetch
    this.nowFn = opts.nowFn ?? Date.now
  }

  async verifyUser(jwt: string): Promise<TbUserProfile | null> {
    if (!jwt) return null
    const now = this.nowFn()
    const jwtExp = decodeJwtExpMs(jwt)
    if (jwtExp !== null && jwtExp <= now) {
      this.userCache.delete(jwt)
      return null
    }

    const cached = this.userCache.get(jwt)
    if (cached && cached.expiresAt > now) {
      return cached.profile
    }
    this.userCache.delete(jwt)

    const res = await this.fetchFn(`${this.tbUrl}/api/auth/user`, {
      method: 'GET',
      headers: { 'X-Authorization': `Bearer ${jwt}` },
    })

    if (res.status === 401 || res.status === 403) {
      return null
    }
    if (!res.ok) {
      throw new Error(`ThingsBoard /api/auth/user failed (${res.status})`)
    }

    const raw = (await res.json()) as RawTbUser
    const profile = toProfile(raw)
    if (!profile) return null

    const cacheUntil = jwtExp !== null ? Math.min(now + MAX_VERIFY_CACHE_MS, jwtExp) : now + MAX_VERIFY_CACHE_MS
    if (this.userCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.userCache.keys().next().value
      if (oldestKey) this.userCache.delete(oldestKey)
    }
    this.userCache.set(jwt, { profile, expiresAt: cacheUntil })
    return profile
  }

  async canAccessDevice(jwt: string, deviceId: string): Promise<boolean> {
    if (!jwt || !deviceId) return false
    const res = await this.fetchFn(`${this.tbUrl}/api/device/${encodeURIComponent(deviceId)}`, {
      method: 'GET',
      headers: { 'X-Authorization': `Bearer ${jwt}` },
    })
    return res.ok
  }

  private async ensureServiceToken(forceRefresh = false): Promise<string> {
    const now = this.nowFn()
    if (!forceRefresh && this.serviceToken && this.serviceTokenExp > now + 10_000) {
      return this.serviceToken
    }
    if (!this.serviceUser || !this.servicePassword) {
      throw new Error('ThingsBoard service credentials (FP_SERVICE_USER/FP_SERVICE_PASSWORD) are not configured')
    }
    if (!forceRefresh && this.loginInFlight) {
      return this.loginInFlight
    }

    const task = (async () => {
      const res = await this.fetchFn(`${this.tbUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: this.serviceUser, password: this.servicePassword }),
      })
      if (!res.ok) {
        throw new Error(`ThingsBoard service login failed (${res.status})`)
      }
      const data = (await res.json()) as { token?: string }
      if (!data.token) {
        throw new Error('ThingsBoard service login returned no token')
      }
      this.serviceToken = data.token
      this.serviceTokenExp = decodeJwtExpMs(data.token) ?? this.nowFn() + 10 * 60_000
      return data.token
    })().finally(() => {
      this.loginInFlight = null
    })

    this.loginInFlight = task
    return task
  }

  private async serviceGetJson<T>(path: string): Promise<T> {
    let token = await this.ensureServiceToken(false)
    let res = await this.fetchFn(`${this.tbUrl}${path}`, {
      method: 'GET',
      headers: { 'X-Authorization': `Bearer ${token}` },
    })

    if (res.status === 401) {
      token = await this.ensureServiceToken(true)
      res = await this.fetchFn(`${this.tbUrl}${path}`, {
        method: 'GET',
        headers: { 'X-Authorization': `Bearer ${token}` },
      })
    }

    if (!res.ok) {
      throw new Error(`ThingsBoard GET ${path} failed (${res.status})`)
    }
    return (await res.json()) as T
  }

  private async listAllPages<T>(basePath: string): Promise<T[]> {
    const items: T[] = []
    let page = 0
    for (;;) {
      const sep = basePath.includes('?') ? '&' : '?'
      const res = await this.serviceGetJson<RawPage<T>>(`${basePath}${sep}pageSize=100&page=${page}`)
      if (Array.isArray(res.data)) {
        items.push(...res.data)
      }
      if (!res.hasNext || page >= 20) break
      page += 1
    }
    return items
  }

  async listPondPeople(deviceId: string): Promise<TbUserProfile[]> {
    const dev = await this.serviceGetJson<{ customerId?: { id?: string } | null }>(
      `/api/device/${encodeURIComponent(deviceId)}`,
    )
    const customerId =
      dev.customerId?.id && dev.customerId.id !== NULL_UUID ? dev.customerId.id : null

    const [customerUsers, tenantUsers] = await Promise.all([
      customerId
        ? this.listAllPages<RawTbUser>(`/api/customer/${encodeURIComponent(customerId)}/users`)
        : Promise.resolve([]),
      this.listAllPages<RawTbUser>('/api/users'),
    ])

    const staffUsers = tenantUsers.filter((u) => u.authority === 'TENANT_ADMIN')
    const byId = new Map<string, TbUserProfile>()
    const serviceEmail = this.serviceUser.toLowerCase()

    for (const raw of [...customerUsers, ...staffUsers]) {
      const profile = toProfile(raw)
      if (!profile) continue
      if (serviceEmail && profile.email.toLowerCase() === serviceEmail) continue
      if (!byId.has(profile.id)) {
        byId.set(profile.id, profile)
      }
    }

    return [...byId.values()]
  }

  async getRuleOwner(deviceId: string, ruleId: number | null): Promise<RuleOwnerKey> {
    if (ruleId === null || !Number.isInteger(ruleId) || ruleId < 1 || ruleId >= 65_000) return 'system'
    const now = this.nowFn()
    const cached = this.ruleCache.get(deviceId)
    if (cached && cached.expiresAt > now) {
      return classifyRuleOwner(ruleId, cached.rules, cached.meta)
    }
    try {
      const encoded = encodeURIComponent(deviceId)
      const [rulesAttrs, serverMetaAttrs] = await Promise.all([
        this.serviceGetJson<Array<{ key?: string; value?: unknown }>>(
          `/api/plugins/telemetry/DEVICE/${encoded}/values/attributes/CLIENT_SCOPE?keys=alarm_rules`,
        ),
        this.serviceGetJson<Array<{ key?: string; value?: unknown }>>(
          `/api/plugins/telemetry/DEVICE/${encoded}/values/attributes/SERVER_SCOPE?keys=rule_meta`,
        ),
      ])
      const rules = parseAlarmRulesAttr(rulesAttrs.find((a) => a.key === 'alarm_rules')?.value)
      let meta = parseRuleMetaAttr(serverMetaAttrs.find((a) => a.key === 'rule_meta')?.value)
      if (Object.keys(meta).length === 0) {
        const clientMetaAttrs = await this.serviceGetJson<Array<{ key?: string; value?: unknown }>>(
          `/api/plugins/telemetry/DEVICE/${encoded}/values/attributes/CLIENT_SCOPE?keys=rule_meta`,
        )
        meta = parseRuleMetaAttr(clientMetaAttrs.find((a) => a.key === 'rule_meta')?.value)
      }
      if (this.ruleCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = this.ruleCache.keys().next().value
        if (oldestKey !== undefined) this.ruleCache.delete(oldestKey)
      }
      this.ruleCache.set(deviceId, { rules, meta, expiresAt: now + RULE_CACHE_MS })
      return classifyRuleOwner(ruleId, rules, meta)
    } catch {
      return classifyRuleOwner(ruleId, [], {})
    }
  }

  async isRuleCriticalOrRange(deviceId: string, ruleId: number): Promise<boolean> {
    try {
      const attrs = await this.serviceGetJson<Array<{ key?: string; value?: unknown }>>(
        `/api/plugins/telemetry/DEVICE/${encodeURIComponent(deviceId)}/values/attributes/CLIENT_SCOPE?keys=alarm_rules`,
      )
      const entry = attrs.find((a) => a.key === 'alarm_rules')
      let rawRules: unknown = entry?.value
      if (typeof rawRules === 'string') {
        try {
          rawRules = JSON.parse(rawRules)
        } catch {
          rawRules = null
        }
      }
      if (rawRules && !Array.isArray(rawRules) && typeof rawRules === 'object') {
        rawRules = (rawRules as { alarm_rules?: unknown }).alarm_rules
      }
      if (Array.isArray(rawRules)) {
        const match = (rawRules as RawAlarmRule[]).find((r) => Number(r?.id) === ruleId)
        if (match) {
          const sev = typeof match.severity === 'string' ? match.severity.toUpperCase() : ''
          const cond = typeof match.condition === 'string' ? match.condition.toLowerCase() : ''
          const op = typeof match.op === 'string' ? match.op.toLowerCase() : ''
          const typ = typeof match.type === 'string' ? match.type.toLowerCase() : ''
          if (sev === 'CRITICAL') return true
          if (
            cond === 'outside' ||
            op === 'outside' ||
            op === 'range' ||
            typ === 'range' ||
            match.range != null
          ) {
            return true
          }
          return false
        }
      }
    } catch {
      // Fall back to active alarm severity inspection below if attribute lookup is unavailable.
    }

    try {
      const active = await this.listAllPages<{
        severity?: string
        details?: { rule_id?: unknown }
      }>(`/api/alarm/DEVICE/${encodeURIComponent(deviceId)}?searchStatus=ACTIVE`)
      return active.some(
        (a) => Number(a.details?.rule_id) === ruleId && a.severity?.toUpperCase() === 'CRITICAL',
      )
    } catch {
      return false
    }
  }

  async recentUnackedCriticalAlarms(sinceMs: number): Promise<AlarmEventPayload[]> {
    const alarms = await this.listAllPages<{
      id?: { id?: string }
      originator?: { id?: string; entityType?: string }
      originatorName?: string
      severity?: string
      type?: string
      createdTime?: number
      details?: { rule_id?: unknown; value?: unknown; title?: unknown }
    }>(`/api/alarms?statusList=ACTIVE_UNACK&severityList=CRITICAL&startTime=${Math.floor(sinceMs)}`)

    const out: AlarmEventPayload[] = []
    for (const a of alarms) {
      const alarmId = a.id?.id
      const device = a.originator?.id
      if (!alarmId || !device) continue
      const rawRuleId = Number(a.details?.rule_id)
      const val = a.details?.value
      out.push({
        device,
        device_name: a.originatorName || device,
        alarm_id: alarmId,
        rule_id: Number.isFinite(rawRuleId) ? rawRuleId : null,
        severity: (a.severity || 'CRITICAL').toUpperCase(),
        status: 'created',
        title: typeof a.details?.title === 'string' && a.details.title ? a.details.title : a.type || 'Alarm',
        value: typeof val === 'number' || typeof val === 'string' ? val : null,
        ack_by: null,
        ts: a.createdTime || Date.now(),
      })
    }
    return out
  }

  async getAlarmAckInfo(
    alarmId: string,
    deviceId: string,
  ): Promise<{ acknowledged: boolean; cleared: boolean; ackTs: number; ackBy: string | null } | null> {
    try {
      const info = await this.serviceGetJson<{
        acknowledged?: boolean
        cleared?: boolean
        ackTs?: number
      }>(`/api/alarm/info/${encodeURIComponent(alarmId)}`)

      const acknowledged = Boolean(info.acknowledged)
      const cleared = Boolean(info.cleared)
      const ackTs = Number(info.ackTs) || 0
      if (!acknowledged) {
        return { acknowledged: false, cleared, ackTs, ackBy: null }
      }

      let ackBy: string | null = null
      try {
        const audit = await this.serviceGetJson<
          RawPage<{
            actionType?: string
            userName?: string
            actionData?: { entity?: { id?: { id?: string } } }
          }>
        >(`/api/audit/logs/entity/DEVICE/${encodeURIComponent(deviceId)}?pageSize=20&page=0`)
        const hit = (audit.data ?? []).find(
          (row) => row.actionType === 'ALARM_ACK' && row.actionData?.entity?.id?.id === alarmId,
        )
        if (hit?.userName) ackBy = hit.userName
      } catch {
        // Audit lookup is best-effort for actor name; acknowledged state still triggers editMessageText.
      }
      return { acknowledged: true, cleared, ackTs, ackBy }
    } catch {
      return null
    }
  }
}
