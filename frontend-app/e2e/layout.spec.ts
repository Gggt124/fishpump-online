// A real phone at 360 px with a board that has no sensors and no meters (bench 2026-11-30):
// nothing sticks out of a card, the page never scrolls sideways, and phrases are not broken in the middle.
import { expect, test, type Page } from '@playwright/test'
import { accounts, BARE_BOARD, HOUR_MS, loginButton, meterHistory, mock, resetMock, seedBoard, expectNoSideScroll, seedShop, series, setHistory, signInAny, watchErrors } from './helpers'

const A = 'pond-a'


// plan 3b screens: each one needs the device state seeded in beforeEach, so it shows its real content and not a load error
// `shows` is text only that screen has with the seeded board: a route that fell back to an error card fails on it
/** the routes of the four tabs: their bar must exist */
const TABBED = [`/pond/${A}`, '/graph', '/alerts', '/settings']
const ROUTES: Array<{ route: string; shows: string }> = [
  { route: `/pond/${A}`, shows: 'อุณหภูมิน้ำ' },
  { route: `/pond/${A}/water/temp`, shows: '24 ชม. ที่ผ่านมา' },
  { route: `/pond/${A}/water/ph`, shows: '24 ชม. ที่ผ่านมา' },
  { route: `/pond/${A}/pump`, shows: 'ตั้งเวลาปั๊ม' },
  { route: `/pond/${A}/cooling`, shows: 'เย็นแรงแค่ไหน' },
  { route: `/pond/${A}/wash`, shows: 'รอบล้าง' },
  { route: `/pond/${A}/power`, shows: 'ค่าไฟโดยประมาณ' },
  { route: '/graph', shows: 'ช่วงที่ออกนอกปกติ' },
  { route: '/graph/power', shows: 'ค่าไฟช่วงนี้ประมาณ' },
  { route: '/alerts', shows: 'ใหม่' },
  { route: '/alerts/al-lay', shows: 'ค่าที่บอร์ดเห็น 29.3°' },
  { route: '/settings', shows: 'ร้านที่ดูแล' },
  { route: '/settings/pond-a/pump', shows: 'ชุดเวลา 1' },
  { route: '/settings/pond-a/safe', shows: 'ค่าออกนอกช่วงปลอดภัย' },
  { route: '/settings/pond-a/guard', shows: 'ตัดปั๊มเมื่อไม่มีน้ำนาน' },
  { route: '/settings/pond-a/wifi', shows: 'Wi‑Fi ที่บันทึกไว้' },
  { route: '/settings/display', shows: 'ขนาดตัวอักษร' },
]

let errors: string[]
test.beforeEach(async ({ page, request }) => {
  await resetMock(request)
  const now = Date.now()
  await mock(request, 'device', {
    id: A,
    telemetry: BARE_BOARD,
    alarms: [
      { id: 'al-lay', type: 'rule_2', severity: 'MAJOR', startTs: now - HOUR_MS, details: { name: 'น้ำร้อน', rule_id: 2, signal: 'pt100_temp_c', value: 29.3 } },
      { id: 'al-old', type: 'rule_1', severity: 'MAJOR', startTs: now - 3 * HOUR_MS, cleared: true, clearTs: now - 2 * HOUR_MS, details: { name: 'pH ผิดช่วง', rule_id: 1, signal: 'water_ph', value: 6.5 } },
    ],
  })
  await seedBoard(request)
  await setHistory(request, 'pt100_temp_c', series(now - 24 * HOUR_MS, now, 15 * 60_000, (ts) => (ts > now - 10 * HOUR_MS && ts < now - 8 * HOUR_MS ? 30.2 : 26.4)))
  await setHistory(request, 'water_ph', series(now - 24 * HOUR_MS, now, 15 * 60_000, () => 7.6))
  await setHistory(request, 'pump_energy_wh', meterHistory(48, 100, now))
  await setHistory(request, 'chiller_energy_wh', meterHistory(48, 50, now))
  await page.setViewportSize({ width: 360, height: 800 })
  errors = watchErrors(page)
})
test.afterEach(() => {
  expect(errors, 'uncaught page errors').toEqual([])
})

async function open(page: Page, route: string, fontSize: string | null, shows?: string) {
  await page.goto(route)
  if (shows) {
    await expect(page.getByText(shows).first(), `${route} shows its own content`).toBeVisible()
    await expect(page.getByText('ไม่สำเร็จ'), `${route} shows no load error`).toHaveCount(0)
    await expect(page.getByText('ยังไม่ได้ค่าจากบอร์ด'), `${route} has every board value`).toHaveCount(0)
  }
  await expect(page.locator('main .card, main .tile, main .list, main .lst, main .wg').first()).toBeVisible()
  await expect(page.getByText('กำลังโหลด…')).toHaveCount(0)
  if (fontSize) await page.evaluate((f) => { document.documentElement.style.fontSize = f }, fontSize)
  await page.evaluate(() => document.fonts.ready)
}

/** Every descendant of a card or tile lies inside it (1 px tolerance). Parts of an svg are clipped by the svg itself. */
async function expectInsideCards(page: Page) {
  const outside = await page.evaluate(() => {
    const bad: string[] = []
    for (const card of document.querySelectorAll<HTMLElement>('.card, .tile, .row')) {
      const c = card.getBoundingClientRect()
      for (const el of card.querySelectorAll<HTMLElement>('*')) {
        if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue
        if (el.closest('.sr-only')) continue
        const r = el.getBoundingClientRect()
        if (r.width === 0 && r.height === 0) continue
        if (r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1) {
          bad.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').slice(0, 30)}" l${Math.round(r.left - c.left)} r${Math.round(r.right - c.right)}`)
        }
      }
    }
    return bad
  })
  expect(outside, 'elements outside their card').toEqual([])
}

/** The element's text sits on one line: its height is under 1.5 line heights. */
async function expectOneLine(page: Page, selector: string, text: string) {
  const loc = page.locator(selector, { hasText: text }).first()
  await expect(loc, `${text} is on the page`).toBeVisible()
  const m = await loc.evaluate((el) => {
    const cs = getComputedStyle(el)
    const lh = parseFloat(cs.lineHeight)
    return { h: el.getBoundingClientRect().height, lh: Number.isFinite(lh) ? lh : parseFloat(cs.fontSize) * 1.5 }
  })
  expect(m.h, `${text} height ${m.h} vs line ${m.lh}`).toBeLessThan(m.lh * 1.5)
}

for (const [name, fontSize] of [['default text', null], ['text at 200%', '200%']] as const) {
  test(`L1 ${name}: no sideways scroll and nothing sticks out of a card, on every page`, async ({ page }) => {
    test.setTimeout(120_000)
    await signInAny(page, accounts.customer)
    for (const { route, shows } of ROUTES) {
      await open(page, route, fontSize, shows)
      await expectNoSideScroll(page)
      await expectInsideCards(page)
    }
  })

  test(`L2 ${name}: the gauge names${fontSize ? '' : ' and the meter words'} stay on one line`, async ({ page }) => {
    await signInAny(page, accounts.customer)
    await open(page, `/pond/${A}`, fontSize)
    await expectOneLine(page, '.ctitle', 'อุณหภูมิน้ำ')
    await expectOneLine(page, '.ctitle', 'ค่า pH')
    if (!fontSize) await expectOneLine(page, '.prow .sword', 'มิเตอร์ไม่ตอบ')
  })
}

test('L3 the two gauges of a row start their arcs at the same height even when their heads differ (360 px, default text)', async ({ page, request }) => {
  await mock(request, 'device', { id: A, telemetry: { pt100_temp_c: 26.4, pt100_fault: false, water_sensor_fault: false, water_ph: 7.6 } })
  await signInAny(page, accounts.customer)
  await open(page, `/pond/${A}`, null)
  // both heads fit on one line at 360 px with this data, so give the first one a second line the way a wrapped title would
  await page.locator('.card:has(.gd) .chead').first().evaluate((h) => {
    const extra = document.createElement('div')
    extra.style.cssText = 'flex-basis:100%;height:30px'
    h.appendChild(extra)
  })
  const m = await page.locator('.card:has(.gd)').evaluateAll((els) => els.map((e) => ({
    arc: e.querySelector('.gd svg')!.getBoundingClientRect().top,
    head: e.querySelector('.chead')!.getBoundingClientRect().height,
  })))
  expect(m).toHaveLength(2)
  expect(Math.abs(m[0].head - m[1].head), `the heads must differ for this check to mean anything: ${JSON.stringify(m)}`).toBeGreaterThan(4)
  expect(Math.abs(m[0].arc - m[1].arc), `arc tops ${JSON.stringify(m)}`).toBeLessThanOrEqual(1)
})

test('L4 the power card head is one row at default text: icon, title and value share a centre line', async ({ page }) => {
  await signInAny(page, accounts.customer)
  await open(page, `/pond/${A}`, null)
  const head = page.locator('.card:has(.pbody) .chead')
  const centres = await head.evaluate((h) => [...h.children].filter((c) => c.getBoundingClientRect().width > 0).map((c) => { const r = c.getBoundingClientRect(); return r.top + r.height / 2 }))
  expect(centres.length, `children of the head: ${centres}`).toBeGreaterThanOrEqual(3)
  expect(Math.max(...centres) - Math.min(...centres), `centres ${centres}`).toBeLessThanOrEqual(4)
})

test('L5 at 200% the tab labels stay on one line and the last section can be scrolled above the tab bar', async ({ page }) => {
  test.setTimeout(120_000)
  await signInAny(page, accounts.customer)
  for (const { route, shows } of ROUTES) {
    await open(page, route, '200%', shows)
    const bar = page.locator('nav.nav, nav.tabs').first()
    // a detail page has no tab bar; the top-level pages must have one, so a missing bar cannot hide a failure
    if ((await bar.count()) === 0) {
      expect(TABBED.includes(route), `${route} has no tab bar but should`).toBe(false)
      continue
    }
    const labels = await bar.locator('.tab').evaluateAll((els) => els.map((e) => {
      const cs = getComputedStyle(e)
      const pill = e.querySelector('.pill') ?? e.closest('nav')!.querySelector('.pill')
      // F: the label (.btw) is the text; the old bar's tab is the label plus the pill
      const label = e.querySelector('.btw') as HTMLElement | null
      const h = label ? label.getBoundingClientRect().height : e.getBoundingClientRect().height - pill!.getBoundingClientRect().height - 4
      return { text: e.textContent, h, lh: parseFloat(label ? getComputedStyle(label).lineHeight : cs.lineHeight) }
    }))
    for (const l of labels) expect(l.h, `${l.text} on ${route}`).toBeLessThan(l.lh * 1.5)
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight)
      // F's page may scroll in its own main area
      const m = document.querySelector('main.shmain')
      if (m) m.scrollTop = m.scrollHeight
    })
    const m = await page.evaluate(() => {
      const main = document.querySelector('main.shmain') ?? document.querySelector('main.body')!
      return { last: main.lastElementChild!.getBoundingClientRect().bottom, bar: document.querySelector('nav.nav, nav.tabs')!.getBoundingClientRect().top }
    })
    expect(m.last, `last section bottom vs tab bar top on ${route}`).toBeLessThanOrEqual(m.bar + 1)
  }
})

test('L6 at 200% the wordmark on the login page fits inside the screen', async ({ page }) => {
  await page.goto('/login')
  await expect(page.locator('.mark').first()).toBeVisible()
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  const r = await page.locator('.mark').first().evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, w: document.documentElement.clientWidth } })
  expect(r.l).toBeGreaterThanOrEqual(0)
  expect(r.r).toBeLessThanOrEqual(r.w)
})

test('L7 on the login page an input fills its field box, so the whole box takes the tap', async ({ page }) => {
  await page.goto('/')
  await loginButton(page).click()
  for (const label of ['อีเมล', 'รหัสผ่าน']) {
    const input = page.getByLabel(label, { exact: true })
    await expect(input).toBeVisible()
    const m = await input.evaluate((el) => ({ input: el.getBoundingClientRect().height, box: el.closest('.lc')!.getBoundingClientRect().height }))
    expect(m.input, `${label}: input ${m.input} vs box ${m.box}`).toBeGreaterThanOrEqual(m.box - 2)
  }
})

// bench 2026-12-03: in a short window (740×351, a phone turned sideways) the button sat on the wordmark,
// because the wordmark hung 150 px from the top and the button 40 px from the bottom whatever the height
for (const [name, width, height, fontSize] of [['740×351 (phone sideways)', 740, 351, null], ['360×640', 360, 640, null], ['360×800 at 200% text', 360, 800, '200%']] as const) {
  test(`L9 login at ${name}: the wordmark, the button and the sheet never overlap, and the whole sheet can be reached`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/login')
    if (fontSize) await page.evaluate((s) => { document.documentElement.style.fontSize = s }, fontSize)
    const box = (sel: string) => page.locator(sel).first().evaluate((e) => { const b = e.getBoundingClientRect(); return { top: b.top + scrollY, bottom: b.bottom + scrollY } })
    await expect(loginButton(page)).toBeVisible()
    const brand = await box('.brand')
    const welcome = await box('.welcome')
    expect(welcome.top, `welcome ${JSON.stringify(welcome)} vs wordmark ${JSON.stringify(brand)}`).toBeGreaterThanOrEqual(brand.bottom)

    await loginButton(page).click()
    await expect(page.getByLabel('อีเมล')).toBeAttached()
    const small = await box('.brand')
    const sheet = await box('.glass')
    expect(sheet.top, `sheet ${JSON.stringify(sheet)} vs wordmark ${JSON.stringify(small)}`).toBeGreaterThanOrEqual(small.bottom)
    await page.getByLabel('อีเมล').scrollIntoViewIfNeeded()
    await expect(page.getByLabel('อีเมล')).toBeInViewport()
    await loginButton(page).scrollIntoViewIfNeeded()
    await expect(loginButton(page)).toBeInViewport()
  })
}

// ---- plan 3c: the shop screens, on a phone (normal and 200% text) and on a computer ----------------------------------
const SHOP_ROUTES: Array<{ route: string; shows: string }> = [
  { route: '/shop', shows: 'บ่อที่ต้องดูก่อน' },
  { route: '/shop/ponds', shows: 'บ่อทั้งหมด' },
  { route: `/shop/pond/${A}`, shows: 'กันปั๊มเดินแห้ง' },
  { route: '/shop/customers', shows: 'คุณสมชาย' },
  { route: '/shop/add', shows: 'ตั้งชื่อบ่อและลูกค้า' },
  { route: '/shop/firmware', shows: 'รุ่นที่จะส่ง' },
  { route: '/shop/settings', shows: 'ข้อมูลร้าน' },
]

for (const [name, width, fontSize] of [['360 px', 360, null], ['360 px at 200% text', 360, '200%'], ['1280 px', 1280, null]] as const) {
  test(`L8 shop screens at ${name}: no sideways scroll and nothing sticks out of a card or panel`, async ({ page, request }) => {
    test.setTimeout(150_000)
    await seedShop(request)
    await page.setViewportSize({ width, height: width > 400 ? 900 : 800 })
    await page.goto('/')
    await loginButton(page).click()
    await page.getByLabel('อีเมล').fill(accounts.owner.email)
    await page.getByLabel('รหัสผ่าน', { exact: true }).fill(accounts.owner.password)
    await loginButton(page).click()
    await expect(page).toHaveURL(/\/shop$/, { timeout: 10_000 })
    for (const { route, shows } of SHOP_ROUTES) {
      await page.goto(route)
      await expect(page.getByText(shows).first(), `${route} shows its own content`).toBeVisible()
      await expect(page.getByText('ไม่สำเร็จ'), `${route} shows no load error`).toHaveCount(0)
      await expect(page.getByText('กำลังโหลด…')).toHaveCount(0)
      if (fontSize) await page.evaluate((f) => { document.documentElement.style.fontSize = f }, fontSize)
      await page.evaluate(() => document.fonts.ready)
      await expectNoSideScroll(page)
      const outside = await page.evaluate(() => {
        const bad: string[] = []
        for (const card of document.querySelectorAll<HTMLElement>('.card, .tile, .panel, .kpi')) {
          const c = card.getBoundingClientRect()
          for (const el of card.querySelectorAll<HTMLElement>('*')) {
            if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue
            if (el.closest('.sr-only, .wx')) continue
            const r = el.getBoundingClientRect()
            if (r.width === 0 && r.height === 0) continue
            if (r.left < c.left - 1 || r.right > c.right + 1) bad.push(`${el.tagName.toLowerCase()}.${el.className} "${(el.textContent ?? '').slice(0, 30)}" l${Math.round(r.left - c.left)} r${Math.round(r.right - c.right)}`)
          }
        }
        return bad
      })
      expect(outside, `${route}: elements outside their card`).toEqual([])
    }
  })
}

// bench 2026-12-04 on a real phone: the search box of the pond list and the customers was ~600 px tall, because its
// width basis (flex 320px, meant for the header row on a computer) became a height in the phone's column
test('L10 at 360 px the shop search boxes are one field high', async ({ page, request }) => {
  await seedShop(request)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await loginButton(page).click()
  await page.getByLabel('อีเมล').fill(accounts.owner.email)
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(accounts.owner.password)
  await loginButton(page).click()
  await expect(page).toHaveURL(/\/shop$/, { timeout: 10_000 })
  for (const route of ['/shop/ponds', '/shop/customers']) {
    await page.goto(route)
    const box = await page.locator('label.search').boundingBox()
    expect(box, `${route} has a search box`).not.toBeNull()
    expect(box!.height, `${route} search height`).toBeLessThanOrEqual(64)
  }
})

test('L11 at 360 px and 200% the five staff tabs share one row and their labels stay on one line, on shop and pond screens', async ({ page, request }) => {
  test.setTimeout(120_000)
  await seedShop(request)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await loginButton(page).click()
  await page.getByLabel('อีเมล').fill(accounts.owner.email)
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(accounts.owner.password)
  await loginButton(page).click()
  await expect(page).toHaveURL(/\/shop$/, { timeout: 10_000 })
  for (const route of ['/shop', '/alerts', '/settings']) {
    await open(page, route, '200%')
    const labels = await page.locator('nav.nav .tab, nav.tabs .tab').evaluateAll((els) => els.map((e) => {
      const cs = getComputedStyle(e)
      const label = e.querySelector('.btw') as HTMLElement | null
      const pill = e.querySelector('.pill') ?? e.closest('nav')!.querySelector('.pill')
      const text = label ? (label.textContent ?? '') : (e.textContent ?? '').replace(e.querySelector('.badge')?.textContent ?? '', '')
      const h = label ? label.getBoundingClientRect().height : e.getBoundingClientRect().height - pill!.getBoundingClientRect().height - 4
      const lh = parseFloat(label ? getComputedStyle(label).lineHeight : cs.lineHeight)
      return { text, h, top: e.getBoundingClientRect().top, lh }
    }))
    expect(labels.map((l) => l.text), `${route} has the staff tabs`).toEqual(['ภาพรวม', 'บ่อ', 'ลูกค้า', 'แจ้งเตือน', 'ตั้งค่า'])
    for (const l of labels) expect(l.h, `${l.text} on ${route}`).toBeLessThan(l.lh * 1.5)
    // the bar was a 4-column grid, so the fifth tab dropped to a second row (screenshot sweep 2026-12-04)
    for (const l of labels) expect(Math.abs(l.top - labels[0].top), `${l.text} on ${route} sits in the one row`).toBeLessThan(2)
    await expectNoSideScroll(page)
  }
})
