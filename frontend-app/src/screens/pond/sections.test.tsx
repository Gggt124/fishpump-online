import { render, screen } from '@testing-library/react'
import { clockText } from '@/domain/format'
import { derivePond } from '@/domain/pond'
import { phrase } from '@/test/phrase'
import { okSnapshot } from '@/test/snapshots'
import { PondPhoto } from './sections'

const NOW = Date.now()

test('the hero chip says the phone lost its link, with the last time, not "ออนไลน์"', () => {
  const view = derivePond(okSnapshot(NOW), [], NOW, { linkUp: false, linkLost: true })
  const { container } = render(<PondPhoto view={view} now={NOW} since={null} />)
  const chip = container.querySelector('.pond .chip')!
  expect(chip).toHaveTextContent(`มือถือหลุดเน็ต · ล่าสุด ${clockText(NOW - 4000)}`)
  expect(chip.querySelector('.i-wifioff')).not.toBeNull()
  expect(screen.queryByText(/ออนไลน์/)).toBeNull()
})

test('the hero chip still says online when the link is up', () => {
  const view = derivePond(okSnapshot(NOW), [], NOW, { linkUp: true })
  render(<PondPhoto view={view} now={NOW} since={null} />)
  expect(screen.getByText(phrase(/^ออนไลน์ · /))).toBeInTheDocument()
})

test('a board that is offline keeps its offline chip even when the phone link is lost too', () => {
  const s = okSnapshot(NOW)
  s.server.active = { ts: NOW, value: false }
  const view = derivePond(s, [], NOW, { linkUp: false, linkLost: true })
  render(<PondPhoto view={view} now={NOW} since={null} />)
  expect(screen.getByText(/^ออฟไลน์/)).toBeInTheDocument()
})
