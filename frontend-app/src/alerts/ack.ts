import { HttpError } from '@/tb/http'
import type { TbAlarm } from '@/tb/queries'
import type { TbClient } from '@/tb/client'

export type AckOutcome = { ok: true } | { ok: false; error: string }

/**
 * The board first, then ThingsBoard. A board that no longer knows the alarm (restart, or it cleared itself)
 * answers not_found, and the alarm is still acknowledged on ThingsBoard. Any other board answer stops here:
 * ThingsBoard alone must never say "seen" for something the board still holds. Sent once, never repeated.
 */
export async function ackAlert(tb: TbClient, alarm: TbAlarm): Promise<AckOutcome> {
  if (alarm.ruleId === null) return { ok: false, error: 'invalid_body' }
  const board = await tb.rpc(alarm.deviceId, 'alarms.ack', { id: alarm.ruleId })
  if (!board.ok && board.error !== 'not_found') return { ok: false, error: board.error }
  try {
    await tb.ackAlarm(alarm.id)
  } catch (e) {
    return { ok: false, error: e instanceof HttpError && e.status !== 0 ? 'rpc_failed' : 'network' }
  }
  return { ok: true }
}

/** Record shop acknowledgement in ThingsBoard alarm details without touching the customer ack state. */
export async function ackShopAlert(tb: TbClient, alarm: TbAlarm, by: { id: string; name: string }): Promise<AckOutcome> {
  try {
    await tb.ackShopAlarm(alarm, by)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof HttpError && e.status !== 0 ? 'rpc_failed' : 'network' }
  }
}
