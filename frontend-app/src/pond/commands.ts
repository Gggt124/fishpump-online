// Pump commands (spec 7.2, F3) and the unlock flow (spec 15).
import { useEffect, useRef, useState } from 'react'
import { str } from '@/domain/values'
import type { RpcResult } from '@/tb/client'
import { useTb } from '@/tb/context'
import type { DeviceSnapshot } from '@/tb/live'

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

/** The newest flow / dry-run value time before a command, so later values can be told apart without trusting phone clocks. */
export function baselineOf(s: DeviceSnapshot): number {
  return Math.max(s.telemetry.flow_on?.ts ?? 0, s.telemetry.dry_run_state?.ts ?? 0)
}

/** After the pump was started: did water start flowing, or did the guard stop it again? */
export function unlockProgress(s: DeviceSnapshot, baseline: number): 'waiting' | 'flowing' | 'stopped_again' {
  const dry = s.telemetry.dry_run_state
  const state = str(dry)
  if (dry && dry.ts > baseline && (state === 'waiting' || state === 'locked')) return 'stopped_again'
  const flow = s.telemetry.flow_on
  if (flow && flow.ts > baseline && flow.value === true) return 'flowing'
  return 'waiting'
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
