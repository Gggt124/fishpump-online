// /_ui, the F parts gallery (dev build only): the old CSS must not touch F parts, text and tap sizes hold, no sideways scroll.
import { expect, test, type Page } from '@playwright/test'

type Layout = 'phone' | 'desk' | 'auto'
const open = async (page: Page, w: number, layout: Layout, extra = '') => {
  await page.setViewportSize({ width: w, height: 900 })
  await page.goto(`/_ui?layout=${layout}&motion=off${extra}`)
  await page.locator('.f .ui-frame').waitFor()
  await page.evaluate(() => document.fonts.ready)
}

test("F parts are not touched by the old CSS", async ({ page }) => {
  await open(page, 390, 'phone')
  const got = await page.evaluate(() => {
    const root = document.querySelector('.f') as HTMLElement
    // resolve a token to what the browser computes (a colour token becomes rgb, a length becomes px)
    const probe = (prop: string, token: string) => {
      const el = document.createElement('div')
      el.style.setProperty(prop, `var(${token})`)
      root.appendChild(el)
      const v = getComputedStyle(el).getPropertyValue(prop)
      el.remove()
      return v
    }
    const pick = (el: Element) => {
      const s = getComputedStyle(el)
      return {
        bg: s.backgroundColor, bw: s.borderTopWidth, pad: s.padding, fam: s.fontFamily, fs: s.fontSize, rad: s.borderTopLeftRadius,
        shadow: s.boxShadow, minH: s.minHeight,
      }
    }
    const note = document.querySelector('.f .ui-blk .note.info:not([inert] *)') ?? document.querySelector('.f .note.info')
    const warn = document.querySelector('.f .note.warn')
    const seg = document.querySelector('.f .ui-blk .seg') ?? document.querySelector('.f .seg')
    return {
      note: note && pick(note), warn: warn && pick(warn), seg: seg && pick(seg), segBtn: seg && pick(seg.querySelector('button')!),
      surface: probe('background-color', '--surface'), warnBg: probe('background-color', '--warn-bg'),
      rMd: probe('border-top-left-radius', '--r-md'), rXl: probe('border-top-left-radius', '--r-xl'),
      ring: probe('box-shadow', '--shadow-ring-well'), ringField: probe('box-shadow', '--shadow-ring-field'),
    }
  })
  // .f .note {padding .75rem .875rem; font-size .875rem; border-radius var(--r-xl)}; .note.info {surface + ring-well}
  expect(got.note).toBeTruthy()
  expect(got.note!.bg).toBe(got.surface)
  expect(got.note!.shadow).toBe(got.ring)
  expect(got.note!.bw).toBe('0px')
  expect(got.note!.pad).toBe('12px 14px')
  expect(got.note!.fs).toBe('14px')
  expect(got.note!.rad).toBe(got.rXl)
  expect(got.note!.fam).toContain('IBM Plex Sans Thai')
  expect(got.note!.fam).not.toContain('Anuphan')
  expect(got.warn!.bg).toBe(got.warnBg)
  // .f .seg {padding .1875rem; surface; ring-field; r-md}; its buttons: min-height 2.75rem, .875rem, 500
  expect(got.seg!.bg).toBe(got.surface)
  expect(got.seg!.shadow).toBe(got.ringField)
  expect(got.seg!.bw).toBe('0px')
  expect(got.seg!.pad).toBe('3px')
  expect(got.seg!.rad).toBe(got.rMd)
  expect(got.seg!.fam).toContain('IBM Plex Sans Thai')
  expect(got.seg!.fam).not.toContain('Anuphan')
  expect(got.segBtn.minH).toBe('44px')
  expect(got.segBtn.fs).toBe('14px')
  expect(got.segBtn.fam).toContain('IBM Plex Sans Thai')
})

for (const [w, layout] of [[390, 'phone'], [1440, 'desk']] as const) {
  test(`no text on /_ui is smaller than 12px (${w})`, async ({ page }) => {
    await open(page, w, layout)
    const small = await page.evaluate(() => {
      const out: string[] = []
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent?.trim()
        const el = n.parentElement
        if (!text || !el) continue
        if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue
        if (el.closest('[aria-hidden="true"]') || el.closest('.sr-only')) continue
        const fs = parseFloat(getComputedStyle(el).fontSize)
        if (fs < 12) out.push(`${fs}px ${el.tagName}.${el.className?.baseVal ?? el.className} "${text.slice(0, 30)}"`)
      }
      return out
    })
    expect(small).toEqual([])
  })
}

test('every button and link on /_ui at 390 is at least 44x44', async ({ page }) => {
  await open(page, 390, 'phone')
  const small = await page.evaluate(() => {
    const out: string[] = []
    for (const el of document.querySelectorAll('.f button, .f a[href], .f [role="button"], .f [role="link"]')) {
      if (el.closest('.fd') || el.closest('[inert]')) continue
      const s = getComputedStyle(el)
      if (s.display === 'none' || s.visibility === 'hidden') continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) continue
      // doc 1: a small look may widen its press area, and the parts do it with an ::after that sticks out of the box
      const after = getComputedStyle(el, '::after')
      const grown = after.content !== 'none' && after.position === 'absolute'
      const w = Math.max(r.width, grown ? parseFloat(after.width) || 0 : 0)
      const h = Math.max(r.height, grown ? parseFloat(after.height) || 0 : 0)
      if (w < 44 - 0.5 || h < 44 - 0.5) {
        out.push(`${Math.round(w * 10) / 10}x${Math.round(h * 10) / 10} ${el.tagName}.${el.className} in ${el.closest('.ui-bar') ? 'toolbar' : (el.closest('.ui-blk')?.querySelector('h3')?.textContent ?? '?')} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 25)}"`)
      }
    }
    return out
  })
  expect(small).toEqual([])
})

// 390 and 1440 use the fixed frames; 768 and 1024 use ?layout=auto, where the page follows the viewport (narrow, then desk)
for (const [w, layout, shown] of [[390, 'phone', 'phone'], [768, 'auto', 'narrow'], [1024, 'auto', 'desk'], [1440, 'desk', 'desk']] as const) {
  test(`no horizontal scroll at ${w}`, async ({ page }) => {
    await open(page, w, layout)
    await expect(page.locator('.f').first()).toHaveAttribute('data-layout', shown)
    const d = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
    expect(d.sw).toBeLessThanOrEqual(d.cw)
  })
}

// doc 3 2: a Dialog or a Sheet opened from inside a Drawer is a window in the middle of the screen, over a scrim that
// covers the whole viewport (a transformed or scrolling Drawer must not become its box)
test('an overlay opened inside a Drawer is centred on the viewport (1440)', async ({ page }) => {
  await open(page, 1440, 'desk')
  await page.getByRole('button', { name: 'เปิดแผงขวาที่เปิดของซ้อน' }).click()
  const measure = (box: string, scrim: string) => page.evaluate(([box, scrim]) => {
    const live = (sel: string) => [...document.querySelectorAll(sel)].find((el) => !el.closest('[inert]')) as HTMLElement
    const r = live(box).getBoundingClientRect()
    const s = live(scrim).getBoundingClientRect()
    return {
      vw: window.innerWidth, vh: window.innerHeight,
      cx: r.left + r.width / 2, cy: r.top + r.height / 2,
      scrim: [s.left, s.top, s.width, s.height],
    }
  }, [box, scrim] as const)
  for (const [opener, box, scrim, close] of [
    ['เปิดหน้าต่างถามจากแผงขวา', '.modal', '.modalbg', 'ยกเลิก'],
    ['เปิดแผ่นล่างจากแผงขวา', '.sheet', '.sheetbg', 'ปิด'],
  ] as const) {
    await page.locator('.drw').getByRole('button', { name: opener }).click()
    await page.locator(`${box}:not([inert] *)`).first().waitFor()
    const m = await measure(box, scrim)
    expect(Math.abs(m.cx - m.vw / 2), `${box} centred across`).toBeLessThanOrEqual(2)
    expect(Math.abs(m.cy - m.vh / 2), `${box} centred down`).toBeLessThanOrEqual(2)
    expect(m.scrim, `${scrim} covers the viewport`).toEqual([0, 0, m.vw, m.vh])
    await page.getByRole('dialog').last().getByRole('button', { name: close, exact: true }).click()
  }
})

// doc 2 7.3: on the phone the SaveBar is at the bottom of the screen, even when the form is short; a long form scrolls
// under it and, at the end, keeps a gap above it
test('the phone SaveBar sits at the bottom of the screen, short form or long (390)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const measure = () => page.evaluate(() => {
    const bar = document.querySelector('.f .sbar')!.getBoundingClientRect()
    const field = [...document.querySelectorAll('.f .shmain fieldset')].pop()!.getBoundingClientRect()
    return { vh: window.innerHeight, barBottom: bar.bottom, barTop: bar.top, fieldBottom: field.bottom }
  })
  await page.goto('/_ui?page=form&layout=phone&motion=off')
  await page.locator('.f .sbar').waitFor()
  const short = await measure()
  expect(Math.abs(short.barBottom - short.vh)).toBeLessThanOrEqual(1)
  // the short form leaves space: the bar is well below the fields, not right under them
  expect(short.barTop - short.fieldBottom).toBeGreaterThan(100)

  await page.goto('/_ui?page=form&rows=30&layout=phone&motion=off')
  await page.locator('.f .sbar').waitFor()
  const top = await measure()
  expect(top.fieldBottom).toBeGreaterThan(top.vh) // long: the fields go past the screen
  expect(Math.abs(top.barBottom - top.vh)).toBeLessThanOrEqual(1)
  // scroll to the end and let the layout settle (fonts and the late first paint move the end by a pixel: seen once as 14 against 15)
  await expect.poll(async () => {
    await page.locator('.f .shmain').evaluate((m) => m.scrollTo(0, m.scrollHeight))
    const end = await measure()
    return Math.abs(end.barBottom - end.vh) <= 1 ? Math.round(end.barTop - end.fieldBottom) : -1
  }, { message: 'the gap between the last field and the bar at the end of the scroll' }).toBeGreaterThanOrEqual(15)
})

// candidates only: FP_SHOTS=1 npx playwright test ui-gallery.spec.ts --update-snapshots (images are reviewed before any baseline is committed)
test('screenshots', async ({ page }) => {
  test.skip(process.env.FP_SHOTS !== '1', 'candidate images only, run with FP_SHOTS=1')
  test.setTimeout(180_000)
  for (const [w, layout] of [[390, 'phone'], [1440, 'desk']] as const) {
    for (const theme of ['light', 'dark']) {
      await open(page, w, layout, `&theme=${theme}`)
      await expect(page).toHaveScreenshot(`ui-${w}-${theme}.png`, { fullPage: true, animations: 'disabled', timeout: 40_000 })
    }
  }
})
