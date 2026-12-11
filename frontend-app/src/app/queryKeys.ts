// Every TanStack Query key of the app is built here, so a key is spelled once and
// invalidating a group cannot miss a screen. Each factory returns the array the
// screens used before this file existed.
export const qk = {
  ponds: (userId: string | undefined) => ['ponds', userId] as const,
  pondSummary: (pondId: string) => ['pond-summary', pondId] as const,
  alarms: (pondId: string) => ['alarms', pondId] as const,
  alarmsCleared: (pondId: string) => ['alarms-cleared', pondId] as const,
  graph: (pondId: string, range: string, kind: string) => ['graph', pondId, range, kind] as const,
  today: (pondId: string, what: string, midnight: number) => ['today', pondId, what, midnight] as const,
  history: (pondId: string, key: string) => ['history', pondId, key, 'day'] as const,
  /** the water page's 24 h at 5 minutes (AVG, MIN, MAX); under the 'history' root so one invalidation covers both */
  waterDay: (pondId: string, key: string) => ['history', pondId, key, 'water-day'] as const,
  alarmCount: (pondId: string, type: string, since: number) => ['alarmCount', pondId, type, since] as const,
  shopContact: (customerId: string | null | undefined) => ['shop', customerId] as const,
  pondHistory: (pondId: string, since: number) => ['pond-history', pondId, since] as const,
  customers: () => ['shop-customers'] as const,
  customerUsers: (customerId: string) => ['customer-users', customerId] as const,
  shopDevices: (userId?: string) => ['shop-devices', userId] as const,
  shopProfile: () => ['shop-profile'] as const,
  fwPackages: () => ['fw-packages'] as const,
  deviceFw: (pondId: string) => ['device-fw', pondId] as const,
  deviceFirmware: (pondId: string) => ['device-firmware', pondId] as const,
  admins: () => ['tenant-admins'] as const,
  provisionInfo: (userId: string | undefined) => ['provision-info', userId] as const,
  addDevices: () => ['add-devices'] as const,
  addSnap: (deviceId: string | null) => ['add-snap', deviceId] as const,
  userSettings: () => ['user-settings'] as const,
}

export type QkRoot =
  | 'ponds' | 'pond-summary' | 'alarms' | 'alarms-cleared' | 'graph' | 'today' | 'history' | 'alarmCount'
  | 'shop' | 'pond-history' | 'shop-customers' | 'customer-users' | 'shop-devices' | 'shop-profile'
  | 'fw-packages' | 'device-fw' | 'device-firmware' | 'tenant-admins' | 'provision-info'
  | 'add-devices' | 'add-snap' | 'user-settings'

/** the first element alone, to invalidate a whole group of keys */
export const qkRoot = (name: QkRoot) => [name] as const
