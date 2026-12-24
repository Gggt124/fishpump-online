import { useRoving } from './useRoving'

export type NavStyleChoice = 'floating' | 'top' | 'drawer'

export const NAV_STYLE_LABELS: Record<NavStyleChoice, string> = {
  floating: 'แคปซูลลอย',
  top: 'แท็บด้านบน',
  drawer: 'ปุ่มเมนู ☰',
}

const ITEMS: Array<{ value: NavStyleChoice; title: string; detail: string }> = [
  { value: 'floating', title: 'แคปซูลลอย', detail: 'กดมือเดียวง่าย · แยกชั้นจากแถบเบราว์เซอร์' },
  { value: 'top', title: 'แท็บด้านบน', detail: 'ไม่มีแถบล่างซ้อน · เห็นครบ 4 แท็บ' },
  { value: 'drawer', title: 'ปุ่มเมนู ☰', detail: 'พื้นที่จอสูงสุด · กด ☰ เพื่อเปิดเมนู' },
]

function Preview({ kind }: { kind: NavStyleChoice }) {
  return (
    <span className={`nsp-prev nsp-${kind}`} aria-hidden="true">
      <span className="nsp-top">
        {kind === 'drawer' && <span className="nsp-ham"><i /><i /><i /></span>}
        <span className="nsp-title" />
      </span>
      {kind === 'top' && (
        <span className="nsp-tabs">
          <i className="on" /><i /><i /><i />
        </span>
      )}
      <span className="nsp-body">
        <span className="nsp-card" />
        <span className="nsp-card sm" />
      </span>
      {kind === 'floating' && (
        <span className="nsp-pill">
          <i className="on" /><i /><i /><i />
        </span>
      )}
    </span>
  )
}

/** Pure presentation picker for mobile navigation style: 3 cards with CSS wireframe previews (no inline SVG). */
export function NavStylePicker({
  value,
  onChange,
  label = 'รูปแบบเมนูมือถือ',
}: {
  value: NavStyleChoice
  onChange: (next: NavStyleChoice) => void
  label?: string
}) {
  const idx = Math.max(ITEMS.findIndex((i) => i.value === value), 0)
  const { ref, onKeyDown } = useRoving<HTMLButtonElement>(ITEMS.length, idx, (i) => onChange(ITEMS[i].value))
  return (
    <div className="nsp-grid" role="radiogroup" aria-label={label}>
      {ITEMS.map((item, i) => {
        const checked = item.value === value
        return (
          <button
            key={item.value}
            ref={ref(i)}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={i === idx ? 0 : -1}
            className="nsp-opt"
            onClick={() => onChange(item.value)}
            onKeyDown={onKeyDown}
          >
            <Preview kind={item.value} />
            <span className="nsp-tx">
              <b>{item.title}</b>
              <span>{item.detail}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
