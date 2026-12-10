import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { Phrases } from './Phrases'

const nb = (c: HTMLElement) => [...c.querySelectorAll('.nb')].map((e) => e.textContent)
const of = (text: string, sep?: string) => render(<p><Phrases text={text} sep={sep} /></p>).container

test('each space-separated phrase is one unit, and the text is unchanged', () => {
  const c = of('เซนเซอร์อุณหภูมิน้ำไม่ตอบ ติดต่อช่าง')
  expect(c.textContent).toBe('เซนเซอร์อุณหภูมิน้ำไม่ตอบ ติดต่อช่าง')
  expect(nb(c)).toEqual(['เซนเซอร์อุณหภูมิน้ำไม่ตอบ', 'ติดต่อช่าง'])
})

test('a long phrase is a unit too (it shrinks to its line and wraps inside, so it cannot overflow)', () => {
  const long = 'ก'.repeat(60)
  expect(nb(of(`สั้น ${long}`))).toEqual(['สั้น', long])
})

test('a clock and its unit stay together', () => {
  const c = of('ข้อมูลล่าสุดเมื่อ 15:12 น.')
  expect(c.textContent).toBe('ข้อมูลล่าสุดเมื่อ 15:12 น.')
  expect(nb(c)).toEqual(['ข้อมูลล่าสุดเมื่อ', '15:12 น.'])
})

test('a dot stays with the phrase before it, so a line never starts with it', () => {
  const c = of('ค่าเก่า · 15:12 น.')
  expect(c.textContent).toBe('ค่าเก่า · 15:12 น.')
  expect(nb(c)).toEqual(['ค่าเก่า ·', '15:12 น.'])
})

test('a number stays with its unit', () => {
  expect(nb(of('ออนไลน์ · 15 วินาทีที่แล้ว'))).toEqual(['ออนไลน์ ·', '15 วินาทีที่แล้ว'])
})

test('a separator breaks only at the separator', () => {
  const c = of('ปกติ 24–28° · ยังไม่ได้ตั้ง', ' · ')
  expect(c.textContent).toBe('ปกติ 24–28° · ยังไม่ได้ตั้ง')
  expect(nb(c)).toEqual(['ปกติ 24–28°', 'ยังไม่ได้ตั้ง'])
})

test('no text, no output', () => {
  expect(of('').textContent).toBe('')
})

test('the .nb class is an inline box that shrinks to its line, never a nowrap', () => {
  const css = readFileSync('src/styles/legacy/fp.css', 'utf8')
  expect(css).toMatch(/\.nb\{[^}]*display:inline-block/)
  expect(css).not.toMatch(/\.nb\{[^}]*white-space:nowrap/)
})
