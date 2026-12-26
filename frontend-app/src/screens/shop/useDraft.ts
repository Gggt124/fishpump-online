// A form being edited over a value the board reports. The board's own value always wins when it changes:
// after our save (it may have clamped), or after someone else's change. Until then the form shows what
// the user typed, or what the board last accepted from us.
import { useState } from 'react'

interface State<T> {
  /** the board's value (as text) these were made over */
  over: string
  draft: T | null
  accepted: T | null
}

export function useDraft<T>(base: T | null) {
  const key = JSON.stringify(base)
  const [state, setState] = useState<State<T>>({ over: key, draft: null, accepted: null })
  const cur: State<T> = state.over === key ? state : { over: key, draft: null, accepted: null }
  const reference = cur.accepted ?? base
  return {
    /** what the form shows */
    form: cur.draft ?? cur.accepted ?? base,
    /** the user changed something the board does not have */
    dirty: cur.draft !== null && JSON.stringify(cur.draft) !== JSON.stringify(reference),
    edit: (f: T) => setState({ ...cur, draft: f }),
    /** the board took this value: show it until the board reports */
    accept: (f: T) => setState({ over: key, draft: null, accepted: f }),
  }
}
