import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { Phrases } from './Phrases'

const nb = (c: HTMLElement) => [...c.querySelectorAll('.nb')].map((e) => e.textContent)

test('each space-separated phrase is kept on one line, and the text is unchanged', () => {
  const { container } = render(<p><Phrases text="เซนเซอร์อุณหภูมิน้ำไม่ตอบ ติดต่อช่าง" /></p>)
  expect(container.textContent).toBe('เซนเซอร์อุณหภูมิน้ำไม่ตอบ ติดต่อช่าง')
  expect(nb(container)).toEqual(['เซนเซอร์อุณหภูมิน้ำไม่ตอบ', 'ติดต่อช่าง'])
})

test('a phrase longer than 20 characters stays breakable, so nothing can overflow', () => {
  const long = 'ก'.repeat(21)
  const { container } = render(<p><Phrases text={`สั้น ${long} สั้น`} /></p>)
  expect(container.textContent).toBe(`สั้น ${long} สั้น`)
  expect(nb(container)).toEqual(['สั้น', 'สั้น'])
  expect(nb(render(<p><Phrases text={'ก'.repeat(20)} /></p>).container)).toEqual(['ก'.repeat(20)])
})

test('a separator breaks only at the separator', () => {
  const { container } = render(<p><Phrases text="ปกติ 24–28° · ยังไม่ได้ตั้ง" sep=" · " /></p>)
  expect(container.textContent).toBe('ปกติ 24–28° · ยังไม่ได้ตั้ง')
  expect(nb(container)).toEqual(['ปกติ 24–28°', 'ยังไม่ได้ตั้ง'])
})

test('no text, no output', () => {
  expect(render(<p><Phrases text="" /></p>).container.textContent).toBe('')
})

test('the .nb class does not wrap', () => {
  expect(readFileSync('src/styles/fp.css', 'utf8')).toMatch(/\.nb\{[^}]*white-space:nowrap/)
})
