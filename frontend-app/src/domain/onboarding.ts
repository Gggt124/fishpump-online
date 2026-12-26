import type { Role } from './permissions'

export function onboardedAtFrom(settings: Record<string, unknown> | undefined): number | null {
  if (!settings || typeof settings !== 'object') return null
  const fp = settings.fishpump
  if (!fp || typeof fp !== 'object' || Array.isArray(fp)) return null
  const v = (fp as Record<string, unknown>).onboarded_at
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null
}

/** True only once user settings have arrived for a customer who has not yet finished /start. */
export function needsOnboarding(role: Role | null, settings: Record<string, unknown> | undefined): boolean {
  if (role !== 'customer' || settings === undefined) return false
  return onboardedAtFrom(settings) === null
}
