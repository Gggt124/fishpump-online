import {
  type NotifyClient,
  type NotifyMe,
  type NotifyMute,
  type NotifyPerson,
  type NotifyPrefsPatch,
  type TelegramTestResult,
  NotifyUnavailableError,
} from '@/notify/client'

export interface FakeNotify extends NotifyClient {
  state: NotifyMe
  mutesList: NotifyMute[]
  peopleByDevice: Record<string, NotifyPerson[]>
  linkUrl: string
  unavailable: boolean
  testResult: TelegramTestResult
  savedPrefs: NotifyPrefsPatch[]
  muteCalls: Array<{ deviceId: string; ruleId: number; muted: boolean }>
  linkCalls: number
  unlinkCalls: number
  testCalls: number
  /** Optional hook executed after linkTelegram() is called (e.g., to simulate pressing Start in Telegram). */
  onLink?: () => void
}

export function createFakeNotify(init?: Partial<Pick<FakeNotify, 'state' | 'mutesList' | 'peopleByDevice' | 'unavailable' | 'linkUrl' | 'testResult'>>): FakeNotify {
  const fake: FakeNotify = {
    state: init?.state ?? {
      telegram: { state: 'none', username: null },
      email: 'somchai@gmail.com',
      levels: { warning: true, info: false },
      quiet: { on: false, from: '22:00', to: '06:00' },
    },
    mutesList: init?.mutesList ? [...init.mutesList] : [],
    peopleByDevice: init?.peopleByDevice ? { ...init.peopleByDevice } : {},
    linkUrl: init?.linkUrl ?? 'https://t.me/fishpump_bot?start=mock-token',
    unavailable: init?.unavailable ?? false,
    testResult: init?.testResult ?? { ok: true },
    savedPrefs: [],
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
        levels: { ...fake.state.levels, ...patch.levels },
        quiet: { ...fake.state.quiet, ...patch.quiet },
      }
      return structuredClone(fake.state)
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
      return fake.testResult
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
