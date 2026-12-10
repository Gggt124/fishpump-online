import type { ReactNode } from 'react'

/** Doc 2 7.3, phone: sticks to the bottom of the screen, opaque. Holds the one primary button. On a computer the
 *  save button sits at the end of the SettingsCard instead. */
export function SaveBar({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <div className="sbar">
      {note && <p className="sbnote">{note}</p>}
      {children}
    </div>
  )
}
