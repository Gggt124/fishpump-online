import { useLocation, useNavigate } from 'react-router'
import { pondLook } from '@/app/shells/customerChrome'
import { usePondReadOnly } from '@/pond/preview'
import { rememberPond, sortedPonds, type PondItem } from '@/pond/usePonds'
import { pondName } from '@/tb/queries'
import { OptionRow } from '@/ui/List'
import { Phrases } from '@/ui/Phrases'
import { Sheet } from '@/ui/Sheet'

/** The part of the address after /pond/{id}, kept when the pond changes; a job in progress belongs to its own pond. */
function subPage(pathname: string, current: string): string {
  const base = `/pond/${current}`
  const rest = pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : ''
  return rest.startsWith('/working/') ? '' : rest
}

/** Doc 3 3.5, board เลือกบ่อ: a bottom sheet on the phone, a window on the computer. Ponds that need attention first. */
export function PondPicker({ open, onClose, ponds, current }: {
  open: boolean
  onClose: () => void
  ponds: PondItem[]
  current: string
}) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { readOnly } = usePondReadOnly()
  const pick = (id: string) => {
    rememberPond(id)
    onClose()
    if (id !== current) navigate(`/pond/${id}${subPage(pathname, current)}${readOnly ? '?preview=1' : ''}`)
  }
  return (
    <Sheet open={open} onClose={onClose} title="เลือกบ่อ">
      <div role="radiogroup" aria-label="บ่อ">
        {sortedPonds(ponds).map((p) => {
          const look = pondLook(p)
          return (
            <OptionRow
              key={p.id}
              icon={look.icon}
              tone={look.tone}
              title={pondName(p)}
              detail={look.line}
              selected={p.id === current}
              onSelect={() => pick(p.id)}
            />
          )
        })}
      </div>
      <p className="shcap">
        <Phrases text="อยากเพิ่มบ่อใหม่ ให้ร้านที่ดูแลเพิ่มให้ แล้วบ่อจะขึ้นในรายการนี้เอง" />
      </p>
    </Sheet>
  )
}
