import { describe, expect, test } from 'vitest'
import { onboardedAtFrom, needsOnboarding } from './onboarding'

describe('onboarding', () => {
  test('onboardedAtFrom extracts finite positive fishpump.onboarded_at timestamp', () => {
    expect(onboardedAtFrom(undefined)).toBeNull()
    expect(onboardedAtFrom({})).toBeNull()
    expect(onboardedAtFrom({ fishpump: { onboarded_at: 0 } })).toBeNull()
    expect(onboardedAtFrom({ fishpump: { onboarded_at: 'bad' } })).toBeNull()
    expect(onboardedAtFrom({ fishpump: { onboarded_at: 1_700_000_000_000 } })).toBe(1_700_000_000_000)
  })

  test('needsOnboarding is true only for customer role when user settings loaded without onboarded_at', () => {
    expect(needsOnboarding('customer', undefined)).toBe(false)
    expect(needsOnboarding('customer', {})).toBe(true)
    expect(needsOnboarding('customer', { fishpump: { onboarded_at: 1_700_000_000_000 } })).toBe(false)
    expect(needsOnboarding('family', {})).toBe(false)
    expect(needsOnboarding('owner', {})).toBe(false)
    expect(needsOnboarding('technician', {})).toBe(false)
    expect(needsOnboarding(null, {})).toBe(false)
  })
})
