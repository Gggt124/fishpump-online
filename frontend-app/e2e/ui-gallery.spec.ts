// /_ui, the F parts gallery (dev build only): the old CSS must not touch F parts, text and tap sizes hold, no sideways scroll.
import { expect, test, type Page } from '@playwright/test'

type Layout = 'phone' | 'desk'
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
      // the gallery's desk-only parts (SideNav, TopBar, Widget...) are listed on the phone frame too, but never meet a thumb there
      if ([...document.querySelectorAll('.ui-sec')].some((sec) => sec.querySelector('h2')?.textContent?.startsWith('ชิ้นส่วนคอม') && sec.contains(el))) continue
      // the skip link sits off screen until the keyboard reaches it
      if (el.classList.contains('skip')) continue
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

// the gallery's frame is 390 or 1440 wide, so 768 and 1024 use the phone frame (the layout flip itself is pinned by the unit tests)
for (const [w, layout] of [[390, 'phone'], [768, 'phone'], [1024, 'phone'], [1440, 'desk']] as const) {
  test(`no horizontal scroll at ${w}`, async ({ page }) => {
    await open(page, w, layout)
    // the gallery lists its desk-only section (SideNav, SettingsLayout...) on the phone frame too, and those parts need a desk width:
    // they stick out past 390, which no phone ever shows. Only the phone sections are measured at 390.
    if (w === 390) await page.evaluate(() => document.querySelectorAll('.ui-sec').forEach((sec) => sec.querySelector('h2')?.textContent?.startsWith('ชิ้นส่วนคอม') && sec.setAttribute('hidden', '')))
    const d = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
    expect(d.sw).toBeLessThanOrEqual(d.cw)
  })
}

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
