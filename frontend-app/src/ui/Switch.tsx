/** An on/off switch (board ง4, ง6). The whole 48 px band around it takes the tap. */
export function Switch({ label, checked, onChange, disabled }: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={checked ? 'sw' : 'sw no'}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  )
}
