// The board's Wi-Fi attribute, the scan reply, and where a network change stands (screen ง5).
import type { RpcReply } from '@/tb/rpc'

export interface WifiInfo {
  ssid: string | null
  ip: string | null
  auto: boolean
  profiles: Array<{ ssid: string; connected: boolean }>
}

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** The `wifi` client attribute (docs/firmware/device-api.md, attributes), or null when it has not arrived. */
export function wifiFrom(attr: unknown): WifiInfo | null {
  if (!attr || typeof attr !== 'object' || Array.isArray(attr)) return null
  const a = attr as Record<string, unknown>
  const profiles = Array.isArray(a.profiles)
    ? a.profiles.flatMap((p) => {
        const ssid = text((p as { ssid?: unknown } | null)?.ssid)
        return ssid ? [{ ssid, connected: (p as { connected?: unknown }).connected === true }] : []
      })
    : []
  return { ssid: text(a.ssid), ip: text(a.ip), auto: a.auto === true, profiles }
}

export interface ScanRow {
  ssid: string
  rssi: number | null
}

/** The networks a `wifi.scan` reply lists: one row per name (its strongest signal), strongest first, no empty names. */
export function scanList(reply: RpcReply): ScanRow[] {
  const raw = Array.isArray(reply.networks) ? reply.networks : []
  const best = new Map<string, number | null>()
  for (const n of raw) {
    const ssid = text((n as { ssid?: unknown } | null)?.ssid)
    if (!ssid) continue
    const r = (n as { rssi?: unknown }).rssi
    const rssi = typeof r === 'number' && Number.isFinite(r) ? r : null
    const seen = best.get(ssid)
    if (!best.has(ssid) || (rssi !== null && (seen === null || seen === undefined || rssi > seen))) best.set(ssid, rssi)
  }
  return [...best].map(([ssid, rssi]) => ({ ssid, rssi })).sort((a, b) => (b.rssi ?? -Infinity) - (a.rssi ?? -Infinity))
}

export type SwitchState = { phase: 'restarting' | 'joined' | 'rolled_back' | 'unknown'; target: string; previous: string | null }

const GIVE_UP_MS = 5 * 60_000

/**
 * Where a Wi-Fi change stands. Only what the board reported after the request counts: an old ssid or an old
 * `active` flag proves nothing. A rollback is "not connected", never joined.
 * `sentAt` and the two timestamps are ThingsBoard time (sentAt is the newest one held when the request went);
 * `waitedMs` is how long this phone has waited, on the phone's own clock. The two clocks are never compared.
 */
export function wifiSwitchState(
  target: string, previous: string | null, sentAt: number, waitedMs: number,
  active: boolean, activeTs: number, ssid: string | null, ssidTs: number,
): SwitchState {
  const state = (phase: SwitchState['phase']): SwitchState => ({ phase, target, previous })
  if (ssid === target && ssidTs > sentAt) return state('joined')
  if (ssid !== null && ssid !== target && ssidTs > sentAt && active && activeTs > sentAt) return state('rolled_back')
  if (waitedMs > GIVE_UP_MS) return state('unknown')
  return state('restarting')
}
