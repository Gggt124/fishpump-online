import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { Phrases } from './Phrases'
import { AlertStrip } from './AlertStrip'
import { Dialog } from './Dialog'
import { Empty } from './Feedback'
import { Note } from './Note'
import { StatusHero } from './StatusHero'
import { Toast } from './Toast'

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

test('the F layer has its own .nb box: F pages do not load the legacy CSS (phrases broke "02-123- / 4567")', () => {
  const css = readFileSync('src/styles/f/base.css', 'utf8')
  expect(css).toMatch(/\.f \.nb \{[^}]*display:\s*inline-block/)
  expect(css).not.toMatch(/\.f \.nb \{[^}]*white-space:\s*nowrap/)
})

test('a phrase piece looks like the text around it: the detail rules reach only their own line (a title shrank to 12px grey)', () => {
  const css = readFileSync('src/styles/f/status.css', 'utf8')
  // ".sx span" / ".empty span" also matched the .nb pieces inside the bold title
  expect(css).not.toMatch(/\.(sx|empty) span/)
  expect(css).toMatch(/\.f \.status \.sx > span \{/)
  expect(css).toMatch(/\.f \.strip \.sx > span \{/)
  expect(css).toMatch(/\.f \.empty > span \{/)
})

test('every part that shows a Thai sentence breaks it only between phrases (it broke "ไม่ / ได้" on a phone)', () => {
  const t = 'แจ้งเตือนส่งเข้า Telegram ไม่ได้'
  const d = 'ระหว่างนี้ส่งทาง email ให้ทุกระดับแทน'
  const parts = [
    <AlertStrip key="a" level="warn" icon="warn" title={t} detail={d} />,
    <Note key="n" level="warn">{t}</Note>,
    <StatusHero key="h" level="ok" title={t} detail={d} />,
    <Toast key="t">{t}</Toast>,
    <Empty key="e" icon="ok" tone="guard" title={t} detail={d} />,
    <Dialog key="d" open title={t} detail={d} confirm={{ label: 'ตกลง', variant: 'primary', onClick: () => {} }} cancel={{ onClick: () => {} }} />,
  ]
  for (const p of parts) {
    const { container, unmount } = render(<div className="f">{p}</div>)
    const root = container.querySelector('.strip, .note, .status, .toast, .empty') ?? document.querySelector('.modal')!
    expect([...root.querySelectorAll('.nb')].map((s) => s.textContent)).toContain('Telegram')
    unmount()
  }
})
