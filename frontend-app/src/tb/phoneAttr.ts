// ThingsBoard CE 4.3.1 stores a digits-only text attribute as a number: "0800000000" comes back as
// 800000000, the leading 0 gone (bench 2026-12-03). The shop phone is written as "tel:<phone>", which
// stays text, and read back without the prefix. A phone already turned into a number cannot be dialled
// as it is, so it reads as none until the owner saves it again.

const PREFIX = 'tel:'

/** the attribute value for a phone; empty text clears it */
export const phoneToAttr = (phone: string | null): string => (phone ? PREFIX + phone : '')

/** the phone in an attribute value, or null */
export function phoneFromAttr(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const p = (v.startsWith(PREFIX) ? v.slice(PREFIX.length) : v).trim()
  return p || null
}
