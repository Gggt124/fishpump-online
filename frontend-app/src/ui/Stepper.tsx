import { Icon } from './Icon'

/** A number with a − and a + button (board ง2, ง6). The caller says what the middle shows and when an end is reached. */
export function Stepper({ label, value, text, onStep, min, max }: {
  label: string
  value: number
  text: string
  onStep: (dir: -1 | 1) => void
  /** the value is at its lowest */
  min: boolean
  /** the value is at its highest */
  max: boolean
}) {
  const size = { minHeight: 48, minWidth: 48 }
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`ลด${label}`} disabled={min} onClick={() => onStep(-1)} style={size}><Icon name="minus" /></button>
      <span aria-live="polite" data-value={value}>{text}</span>
      <button type="button" aria-label={`เพิ่ม${label}`} disabled={max} onClick={() => onStep(1)} style={size}><Icon name="plus" /></button>
    </div>
  )
}
