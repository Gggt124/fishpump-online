// Pump commands (spec 7.2, F3) and the unlock flow (spec 15).
import { useEffect, useRef, useState } from 'react'
import { dryRunState, num, phaseOf } from '@/domain/values'
import type { RpcResult } from '@/tb/client'
import { useTb } from '@/tb/context'
import type { DeviceSnapshot, TsValue } from '@/tb/live'

export type StopChoice = 15 | 30 | 60 | 'until_started'

/** A timed stop needs contract_version 2 or more (resume_after_min); otherwise a plain stop. */
export function stopRequest(choice: StopChoice, contractVersion: number | null): { method: string; params?: object } {
  if (choice !== 'until_started' && contractVersion !== null && contractVersion >= 2) {
    return { method: 'pump.control', params: { system: 'water', action: 'stop', resume_after_min: choice } }
  }
  return { method: 'pump.stop' }
}

/** The rule id of the dry-run alarm in an alarms.status reply: the active entry that has dry_run. Never hard-coded. */
export function findDryRunAlarmId(reply: Record<string, unknown>): number | null {
  const active = reply.active
  if (!Array.isArray(active)) return null
  for (const a of active as Array<{ rule_id?: unknown; dry_run?: unknown }>) {
    if (a && typeof a === 'object' && a.dry_run && typeof a.rule_id === 'number') return a.rule_id
  }
  return null
}

/** The newest flow, dry-run, relay and phase value time before a command, so later values can be told apart without trusting phone clocks. */
export function baselineOf(s: DeviceSnapshot): number {
  const t = s.telemetry
  return Math.max(t.flow_on?.ts ?? 0, t.dry_run_state?.ts ?? 0, t.relay1_on?.ts ?? 0, t.pump_phase?.ts ?? 0)
}

/** prime_sec + dry_trip_sec of the board in seconds, or null when the board has not sent them. */
export function flowLimitSec(s: DeviceSnapshot): number | null {
  const cfg = s.client.cfg_protection?.value as { pump?: { prime_sec?: unknown; dry_trip_sec?: unknown } } | undefined
  const prime = num({ ts: 0, value: cfg?.pump?.prime_sec })
  const trip = num({ ts: 0, value: cfg?.pump?.dry_trip_sec })
  return prime !== null && trip !== null ? prime + trip : null
}

/** How long a start may wait for water before the app gives up: the board's limit plus 60 s. */
export function flowLimitMs(s: DeviceSnapshot): number | undefined {
  const sec = flowLimitSec(s)
  return sec === null ? undefined : (sec + 60) * 1000
}

/** Has the pump been seen on (relay on, or phase ON) since the baseline? Only then can a rest mean "ran, then rested". */
export function sawPumpOn(s: DeviceSnapshot, baseline: number): boolean {
  const relay = s.telemetry.relay1_on
  const phase = s.telemetry.pump_phase
  return (!!relay && relay.ts > baseline && relay.value === true) || (!!phase && phase.ts > baseline && phaseOf(phase) === 'on')
}

/**
 * After the pump was started: did water start flowing, did the guard stop it again, or did the board's own
 * timer rest the pump (seen on first, then relay off, phase OFF, guard not tripped) before water or a trip was seen?
 */
export function unlockProgress(s: DeviceSnapshot, baseline: number, sawOn = false): 'waiting' | 'flowing' | 'stopped_again' | 'rested_no_flow' {
  const dry = s.telemetry.dry_run_state
  const state = dryRunState(dry)
  if (dry && dry.ts > baseline && (state === 'wait' || state === 'locked')) return 'stopped_again'
  const flow = s.telemetry.flow_on
  if (flow && flow.ts > baseline && flow.value === true) return 'flowing'
  const relay = s.telemetry.relay1_on
  const phase = s.telemetry.pump_phase
  if (
    sawOn &&
    relay && relay.ts > baseline && relay.value === false &&
    phase && phase.ts > baseline && phaseOf(phase) === 'off' &&
    (state === 'monitor' || state === 'disabled')
  ) return 'rested_no_flow'
  return 'waiting'
}

/** The board values a start is judged by. */
export const FLOW_KEYS = ['flow_on', 'relay1_on', 'pump_phase', 'dry_run_state'] as const

export type FlowSeen = { outcome: ReturnType<typeof unlockProgress>; sawOn: boolean }

/**
 * Judge a start from stored history (a stretch nobody watched): replay the values in time order, a moment at a time,
 * through the same checks a watched page makes, and stop at the first end. So water that flowed and a trip hours later
 * is "flowing", as a watched page would have said. Values from before the baseline only set where the replay begins;
 * values after `until` belong to a later command or run and are ignored.
 */
export function replayFlow(series: Partial<Record<string, TsValue[]>>, baseline: number, until = Infinity): FlowSeen {
  const points = FLOW_KEYS
    .flatMap((k) => (series[k] ?? []).map((p) => ({ k, p })))
    .filter((x) => x.p.ts <= until)
    .sort((a, b) => a.p.ts - b.p.ts)
  const telemetry: Record<string, TsValue> = {}
  const snap: DeviceSnapshot = { telemetry, client: {}, server: {} }
  let sawOn = false
  for (let i = 0; i < points.length; ) {
    // the board sends its values in one message with one time: apply them together
    const ts = points[i].p.ts
    for (; i < points.length && points[i].p.ts === ts; i++) telemetry[points[i].k] = points[i].p
    sawOn ||= sawPumpOn(snap, baseline)
    const outcome = unlockProgress(snap, baseline, sawOn)
    if (outcome !== 'waiting') return { outcome, sawOn }
  }
  return { outcome: 'waiting', sawOn }
}

/** Send one command at a time; a second tap while one is out is ignored (spec 7.2: never send twice). */
export function useCommand(deviceId: string) {
  const tb = useTb()
  const inflight = useRef(false)
  const mounted = useRef(true)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const send = async (method: string, params?: object): Promise<RpcResult | null> => {
    if (inflight.current) return null
    inflight.current = true
    setBusy(true)
    try {
      return await tb.rpc(deviceId, method, params)
    } finally {
      inflight.current = false
      if (mounted.current) setBusy(false)
    }
  }
  return { send, busy }
}
