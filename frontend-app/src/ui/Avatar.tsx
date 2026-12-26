// A Thai vowel written before its letter is not a good first letter (เกษม -> ก)
const LEADING_VOWEL = /^[เแโใไ]/

function initial(name: string): string {
  const chars = Array.from(name.trim())
  const first = chars[0] ?? ''
  return (LEADING_VOWEL.test(first) && chars[1] ? chars[1] : first).toLocaleUpperCase()
}

/** Doc 2 6.4: the first letter on the selected fill. Decorative: the name is always written beside it. */
export function Avatar({ name, size = 40 }: { name: string; size?: 32 | 40 }) {
  return (
    <span className={size === 32 ? 'av s32' : 'av'} aria-hidden="true">
      {initial(name)}
    </span>
  )
}
