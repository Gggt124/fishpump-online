import { canSendDirect } from '@/domain/permissions'
import type { Http } from './http'

export type RpcReply = Record<string, unknown>

export type RpcResult =
  | { ok: true; reply: RpcReply }
  | { ok: false; error: string; reply: RpcReply | null }

export interface RpcOptions {
  /** how long ThingsBoard waits for the board (default 15000 ms) */
  timeoutMs?: number
  /** extra time the app waits for ThingsBoard's own answer (default 5000 ms) */
  graceMs?: number
}

/**
 * Two-way RPC (spec 7.2). The result says what the board answered; nothing is
 * retried here, because the board only dedupes repeats for 30 s.
 */
export async function rpcTwoWay(
  http: Http,
  deviceId: string,
  method: string,
  params?: object,
  opts: RpcOptions = {},
): Promise<RpcResult> {
  if (!canSendDirect(method, params)) return { ok: false, error: 'not_allowed', reply: null }
  const timeoutMs = opts.timeoutMs ?? 15_000
  const res = await http.post<unknown>(
    `/api/plugins/rpc/twoway/${deviceId}`,
    { method, params: params ?? {}, timeout: timeoutMs },
    { timeoutMs: timeoutMs + (opts.graceMs ?? 5000) },
  )
  if (res.status === 200) {
    const body = res.body
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'rpc_failed', reply: null }
    const reply = body as RpcReply
    if (reply.ok === true) return { ok: true, reply }
    return { ok: false, error: typeof reply.error === 'string' && reply.error ? reply.error : 'rpc_failed', reply }
  }
  if (res.status === 408 || res.status === 504) return { ok: false, error: 'no_reply', reply: null }
  if (res.status === 409) return { ok: false, error: 'board_offline', reply: null }
  if (res.status === 0) return { ok: false, error: 'network', reply: null }
  return { ok: false, error: 'rpc_failed', reply: null }
}
