/** Doc 2 4.4. The whole row takes the press; the 24px box is only what you see. */
export function Checkbox({ label, checked, onChange, disabled }: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button type="button" role="checkbox" className="cbxr" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>
      <span className="cbx" aria-hidden="true">
        {checked && (
          <svg width="16" height="16" viewBox="0 0 24 24" focusable="false">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span>{label}</span>
    </button>
  )
}
