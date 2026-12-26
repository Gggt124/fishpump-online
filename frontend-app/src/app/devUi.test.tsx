import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DevUi } from './devUi'

const UI = join(__dirname, '..', 'ui')

/** Ruling R4: the parts are the `export function [A-Z]…` in src/ui/*.tsx (not legacy/, not icons.gen.ts, not use* hooks). */
function parts(): string[] {
  return readdirSync(UI)
    .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
    .flatMap((f) => [...readFileSync(join(UI, f), 'utf8').matchAll(/^export function ([A-Z]\w*)/gm)].map((m) => m[1]))
}

test('every exported ui part appears on /_ui', () => {
  const gallery = readFileSync(join(__dirname, 'devUi.sections.tsx'), 'utf8')
  const names = parts()
  expect(names.length).toBeGreaterThan(50)
  // rendered as an element, not only named in a comment
  const missing = names.filter((n) => !new RegExp(`<${n}[\\s/>]`).test(gallery))
  expect(missing).toEqual([])
})

describe('/_ui ปิดภาพขยับ', () => {
  // the whole gallery, as the route shows it; the +125 W button moves the Ticker from 820 to 945
  async function ticker(query: string) {
    const router = createMemoryRouter([{ path: '/_ui', Component: DevUi }], { initialEntries: [`/_ui${query}`] })
    render(<RouterProvider router={router} />)
    const plus = await screen.findByRole('button', { name: '+125 W' })
    await userEvent.click(plus)
    return plus.parentElement!.querySelector('.tk')!.textContent
  }

  it('motion on: the Ticker starts from the old value', async () => {
    expect(Number(await ticker(''))).toBeLessThan(945)
  })

  it('motion off: the Ticker shows the new value at once, it does not animate', async () => {
    expect(await ticker('?motion=off')).toBe('945')
  })

  it('the toolbar checkbox turns JS motion off too', async () => {
    const router = createMemoryRouter([{ path: '/_ui', Component: DevUi }], { initialEntries: ['/_ui'] })
    render(<RouterProvider router={router} />)
    await userEvent.click(await screen.findByRole('checkbox', { name: 'ปิดภาพขยับ' }))
    const plus = screen.getByRole('button', { name: '+125 W' })
    await userEvent.click(plus)
    expect(plus.parentElement!.querySelector('.tk')!.textContent).toBe('945')
  })
})
