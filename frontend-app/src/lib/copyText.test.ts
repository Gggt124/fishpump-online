import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyText } from './copyText'

// Plain http on the LAN is not a secure context: navigator.clipboard is missing there, so copying must fall back to
// the old execCommand('copy') on a selected text area.

const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
let copied: string | null
let execResult: boolean

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true })
}

beforeEach(() => {
  copied = null
  execResult = true
  Object.defineProperty(document, 'execCommand', {
    configurable: true,
    value: vi.fn((cmd: string) => {
      const el = document.activeElement
      if (cmd === 'copy' && el instanceof HTMLTextAreaElement) copied = el.value.slice(el.selectionStart, el.selectionEnd)
      return execResult
    }),
  })
})

afterEach(() => {
  if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
  Reflect.deleteProperty(document, 'execCommand')
  document.body.innerHTML = ''
})

describe('copyText', () => {
  it('copies with execCommand when there is no clipboard API (plain http)', async () => {
    setClipboard(undefined)
    await copyText('aLr-secret-1')
    expect(copied).toBe('aLr-secret-1')
    expect(document.querySelector('textarea'), 'the helper text area is removed').toBeNull()
  })

  it('gives focus back to the button that was pressed', async () => {
    setClipboard(undefined)
    const button = document.createElement('button')
    document.body.append(button)
    button.focus()
    await copyText('x')
    expect(document.activeElement).toBe(button)
  })

  it('fails when the browser refuses execCommand too', async () => {
    setClipboard(undefined)
    execResult = false
    await expect(copyText('x')).rejects.toThrow()
  })

  it('uses the clipboard API when there is one', async () => {
    const writeText = vi.fn(async () => {})
    setClipboard({ writeText })
    await copyText('https://app/link')
    expect(writeText).toHaveBeenCalledWith('https://app/link')
    expect(document.execCommand).not.toHaveBeenCalled()
  })

  it('falls back to execCommand when the clipboard API refuses', async () => {
    setClipboard({ writeText: vi.fn(async () => { throw new Error('NotAllowedError') }) })
    await copyText('k')
    expect(copied).toBe('k')
  })
})
