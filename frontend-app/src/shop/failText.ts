import { explainError } from '@/domain/errors'
import { HttpError } from '@/tb/http'

/** Thai words for a failed ThingsBoard request of the shop screens: refused by the server, or not reached at all. */
export const failText = (e: unknown): string => explainError(e instanceof HttpError ? 'internal_error' : 'network').text
