import { Fragment } from 'react'

/** A phrase longer than this stays breakable, so a long unbroken string can never push past its box. */
const MAX_NOWRAP = 20

/** Thai vowel and tone marks sit on a letter and take no room of their own, so they do not count. */
const MARKS = /[ัิ-ฺ็-๎]/g
const width = (s: string) => s.replace(MARKS, '').length

/**
 * Thai has no spaces between words, so a browser breaks a line wherever its dictionary allows, in the middle
 * of a phrase. Writers put a space between phrases: each space-separated phrase (or, with `sep`, each part
 * between the separator) is kept on one line. The text itself is unchanged.
 */
export function Phrases({ text, sep = ' ' }: { text: string; sep?: string }) {
  if (!text) return null
  return (
    <>
      {text.split(sep).map((part, i) => (
        <Fragment key={i}>
          {i > 0 && sep}
          {part.length > 0 && width(part) <= MAX_NOWRAP ? <span className="nb">{part}</span> : part}
        </Fragment>
      ))}
    </>
  )
}
