import { Phrases } from '@/ui/Phrases'

/** A section head: the title, and a note that goes under it when the two do not fit side by side. */
export function SecH({ title, note }: { title: string; note?: string }) {
  return (
    <div className="secH">
      <h2><Phrases text={title} /></h2>
      {note ? <span><Phrases text={note} /></span> : null}
    </div>
  )
}
