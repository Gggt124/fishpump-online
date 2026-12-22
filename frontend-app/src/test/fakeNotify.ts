import {
  type NotifyClient,
  type NotifyMe,
  type NotifyMute,
  type NotifyPerson,
  type NotifyPrefsPatch,
  type PondNotifyOverride,
  type PondNotifyOverrideInput,
  type TelegramPauseReason,
  type TelegramTestResult,
  NotifyUnavailableError,
} from '@/notify/client'

export function defaultNotifyMe(over?: Partial<NotifyMe>): NotifyMe {
  return {
    telegram: { state: 'none', username: null },
    email: 'somchai@gmail.com',
    onlineEnabled: true,
    defaultPondEnabled: true,
    channels: {
      telegram: { enabled: true, levels: { critical: true, warning: false, info: false } },
      email: { enabled: true, levels: { critical: true, warning: false, info: false } },
      webPush: { enabled: false, levels: { critical: true, warning: false, info: false }, available: false },
    },
    quiet: { on: false, from: '22:00', to: '07:00', includeCritical: false },
    ruleOwners: { system: true, shop: true, range: false, customer: false },
    channelStatus: { email: 'dryrun', webPush: 'pending_https' },
    ...over,
  }
}

export interface FakeNotify extends NotifyClient {
  state: NotifyMe
  pondPrefsList: PondNotifyOverride[]
  mutesList: NotifyMute[]
  peopleByDevice: Record<string, NotifyPerson[]>
  linkUrl: string
  unavailable: boolean
  testResult: TelegramTestResult
  savedPrefs: NotifyPrefsPatch[]
  savePondPrefCalls: Array<{ deviceId: string; body: PondNotifyOverrideInput }>
  resetPondPrefCalls: string[]
  muteCalls: Array<{ deviceId: string; ruleId: number; muted: boolean }>
  linkCalls: number
  unlinkCalls: number
  testCalls: number
  /** Optional hook executed after linkTelegram() is called (e.g., to simulate pressing Start in Telegram). */
  onLink?: () => void
}

export function createFakeNotify(
  init?: Partial<Pick<FakeNotify, 'state' | 'pondPrefsList' | 'mutesList' | 'peopleByDevice' | 'unavailable' | 'linkUrl' | 'testResult'>>,
): FakeNotify {
  const fake: FakeNotify = {
    state: init?.state ? structuredClone(init.state) : defaultNotifyMe(),
    pondPrefsList: init?.pondPrefsList ? structuredClone(init.pondPrefsList) : [],
    mutesList: init?.mutesList ? [...init.mutesList] : [],
    peopleByDevice: init?.peopleByDevice ? { ...init.peopleByDevice } : {},
    linkUrl: init?.linkUrl ?? 'https://t.me/fishpump_bot?start=mock-token',
    unavailable: init?.unavailable ?? false,
    testResult: init?.testResult ?? { ok: true },
    savedPrefs: [],
    savePondPrefCalls: [],
    resetPondPrefCalls: [],
    muteCalls: [],
    linkCalls: 0,
    unlinkCalls: 0,
    testCalls: 0,

    async me() {
      if (fake.unavailable) throw new NotifyUnavailableError()
      return structuredClone(fake.state)
    },
    async savePrefs(patch) {
      if (fake.unavailable) throw new NotifyUnavailableError()
      fake.savedPrefs.push(patch)
      fake.state = {
        ...fake.state,
        onlineEnabled: patch.onlineEnabled ?? fake.state.onlineEnabled,
        defaultPondEnabled: patch.defaultPondEnabled ?? fake.state.defaultPondEnabled,
        channels: {
          telegram: {
            enabled: patch.channels?.telegram?.enabled ?? fake.state.channels.telegram.enabled,
            levels: {
              critical: patch.channels?.telegram?.levels?.critical ?? fake.state.channels.telegram.levels.critical,
              warning: false,
              info: false,
            },
          },
          email: {
            enabled: patch.channels?.email?.enabled ?? fake.state.channels.email.enabled,
            levels: {
              ...fake.state.channels.email.levels,
              ...patch.channels?.email?.levels,
            },
          },
          webPush: {
            enabled: false,
            levels: {
              ...fake.state.channels.webPush.levels,
              ...patch.channels?.webPush?.levels,
            },
            available: false,
          },
        },
        quiet: { ...fake.state.quiet, ...patch.quiet },
        ruleOwners: { ...fake.state.ruleOwners, ...patch.ruleOwners },
      }
      return structuredClone(fake.state)
    },
    async pondPrefs() {
      if (fake.unavailable) throw new NotifyUnavailableError()
      return structuredClone(fake.pondPrefsList)
    },
    async savePondPref(deviceId, body) {
      if (fake.unavailable) throw new NotifyUnavailableError()
      fake.savePondPrefCalls.push({ deviceId, body: structuredClone(body) })
      const saved: PondNotifyOverride = { deviceId, ...structuredClone(body), updatedAt: Date.now() }
      const idx = fake.pondPrefsList.findIndex((p) => p.deviceId === deviceId)
      if (idx >= 0) fake.pondPrefsList[idx] = saved
      else fake.pondPrefsList.push(saved)
      return structuredClone(saved)
    },
    async resetPondPref(deviceId) {
      if (fake.unavailable) throw new NotifyUnavailableError()
      fake.resetPondPrefCalls.push(deviceId)
      fake.pondPrefsList = fake.pondPrefsList.filter((p) => p.deviceId !== deviceId)
    },
    async linkTelegram() {
      if (fake.unavailable) throw new NotifyUnavailableError()
      fake.linkCalls++
      fake.onLink?.()
      return { url: fake.linkUrl, expiresAt: Date.now() + 600_000 }
    },
    async telegram() {
      if (fake.unavailable) throw new NotifyUnavailableError()
      return { ...fake.state.telegram }
    },
    async testTelegram() {
      if (fake.unavailable) throw new NotifyUnavailableError()
      fake.testCalls++
      if (fake.state.telegram.state !== 'linked') return { ok: false, error: 'not_linked' }
      if (!fake.testResult.ok) return fake.testResult
      const pauseReason: TelegramPauseReason | undefined = !fake.state.onlineEnabled
        ? 'online_off'
        : !fake.state.channels.telegram.enabled
          ? 'channel_off'
          : !fake.state.channels.telegram.levels.critical
            ? 'critical_off'
            : undefined
      return pauseReason ? { ok: true, deliveryPaused: true, pauseReason } : fake.testResult
    },
    async unlinkTelegram() {
      if (fake.unavailable) throw new NotifyUnavailableError()
      fake.unlinkCalls++
      fake.state = { ...fake.state, telegram: { state: 'none', username: null } }
    },
    async mutes() {
      if (fake.unavailable) throw new NotifyUnavailableError()
      return [...fake.mutesList]
    },
    async setMute(deviceId, ruleId, muted) {
      if (fake.unavailable) throw new NotifyUnavailableError()
      fake.muteCalls.push({ deviceId, ruleId, muted })
      if (muted) {
        if (!fake.mutesList.some((m) => m.deviceId === deviceId && m.ruleId === ruleId)) {
          fake.mutesList.push({ deviceId, ruleId })
        }
      } else {
        fake.mutesList = fake.mutesList.filter((m) => !(m.deviceId === deviceId && m.ruleId === ruleId))
      }
    },
    async people(deviceId) {
      if (fake.unavailable) throw new NotifyUnavailableError()
      return [...(fake.peopleByDevice[deviceId] ?? [])]
    },
  }
  return fake
}
