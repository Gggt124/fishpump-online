import { explainError } from '@/domain/errors'
import { HttpError } from '@/tb/http'

/** Thai words for a failed ThingsBoard request of the shop screens: refused by the server, or not reached at all. */
export const failText = (e: unknown): string => explainError(e instanceof HttpError ? 'internal_error' : 'network').text

/** ThingsBoard refused to resend an invite because the account has already been activated */
export const isAlreadyActive = (e: unknown): boolean => {
  if (!(e instanceof HttpError)) return false
  const b = e.body
  const message = typeof b === 'string' ? b : b && typeof b === 'object' ? String((b as { message?: unknown }).message ?? '') : ''
  return /already|activated/i.test(message)
}
