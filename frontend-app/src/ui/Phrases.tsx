import { Fragment } from 'react'

/** Words that belong to the phrase before them: a unit ("15:12 น.") or a dot that must not start a line. */
const TAILS = new Set(['น.', '·'])
const NUMBER = /^[\d.,:]+$/

/** Cut on spaces, but keep a number with its unit and a dot with the phrase before it. */
function units(text: string): string[] {
  const out: string[] = []
  let joinNext = false
  for (const part of text.split(' ')) {
    if (out.length && part && (TAILS.has(part) || joinNext)) out[out.length - 1] += ` ${part}`
    else out.push(part)
    joinNext = NUMBER.test(part)
  }
  return out
}

/**
 * Thai has no spaces between words, so a browser breaks a line wherever its dictionary allows, in the middle
 * of a phrase. Writers put a space between phrases: each space-separated phrase (or, with `sep`, each part
 * between the separator) is an inline box that shrinks to its line. It moves to the next line whole; only a
 * phrase wider than the whole line wraps inside itself, so nothing can overflow. The text itself is unchanged.
 */
export function Phrases({ text, sep = ' ' }: { text: string; sep?: string }) {
  if (!text) return null
  const parts = sep === ' ' ? units(text) : text.split(sep)
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && sep}
          {part.length > 0 ? <span className="nb">{part}</span> : null}
        </Fragment>
      ))}
    </>
  )
}
