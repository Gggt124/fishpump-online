/**
 * Puts text on the clipboard; rejects when the browser will not.
 * navigator.clipboard exists only in a secure context (https or localhost), so on plain http on the LAN this falls
 * back to the old execCommand('copy') on a selected text area, which browsers still allow on a user's tap.
 */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // refused (permissions, focus): try the old way below
    }
  }
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '0'
  area.style.opacity = '0'
  document.body.append(area)
  let ok = false
  try {
    area.focus()
    area.select()
    area.setSelectionRange(0, text.length)
    ok = document.execCommand('copy')
  } finally {
    area.remove()
    before?.focus()
  }
  if (!ok) throw new Error('copy refused')
}
