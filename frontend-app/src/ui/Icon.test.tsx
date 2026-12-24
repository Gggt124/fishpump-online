import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Icon, NEUTRAL_ICONS, type IconName } from './Icon'
import { ICONS } from './icons.gen'

describe('Icon', () => {
  it('every IconName has a duo and a line body', () => {
    const names = Object.keys(ICONS) as IconName[]
    expect(names).toHaveLength(74)
    for (const n of names) {
      expect(ICONS[n].duo, n).toContain('<')
      expect(ICONS[n].line, n).toContain('<')
    }
  })

  it('two duotone icons never share a mask id', () => {
    const { container } = render(<><Icon name="palette" style="line" /><Icon name="palette" style="line" /><Icon name="palette" style="duo" /></>)
    const ids = [...container.querySelectorAll('mask')].map((m) => m.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
    for (const el of container.querySelectorAll('[mask]')) {
      const ref = el.getAttribute('mask')!.match(/#(.+)\)/)![1]
      expect(ids).toContain(ref)
    }
  })

  it('icons are hidden from screen readers', () => {
    const { container } = render(<Icon name="pump" />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('width')).toBe('22')
  })

  it('neutral icons ignore duo', () => {
    expect([...NEUTRAL_ICONS].sort()).toEqual(['cloudx', 'lock', 'pen', 'phone', 'trash'])
    const duo = render(<Icon name="lock" style="duo" />).container.innerHTML
    const line = render(<Icon name="lock" style="line" />).container.innerHTML
    expect(duo).toBe(line)
    const pump = render(<Icon name="pump" style="duo" />).container.innerHTML
    expect(pump).not.toBe(render(<Icon name="pump" style="line" />).container.innerHTML)
  })

  it('tone sets the t- class', () => {
    const { container } = render(<Icon name="temp" tone="temp" />)
    expect(container.querySelector('svg')!.getAttribute('class')).toContain('t-temp')
  })
})
