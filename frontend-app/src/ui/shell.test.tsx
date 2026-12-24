import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { axe } from 'vitest-axe'
import { describe, expect, it, vi } from 'vitest'
import { FRoot } from '@/app/FRoot'
import { AppBar } from './AppBar'
import { BottomNav } from './BottomNav'
import { Drawer } from './Drawer'
import { PageHeader } from './PageHeader'
import { SaveBar } from './SaveBar'
import { SettingsCard, SettingsHubCard, SettingsHubSection, SettingsLayout, SettingsNav, SettingsBackBar, SettingsSplit } from './SettingsLayout'
import { NavItem, SideFooter, SideNav, SideRail } from './SideNav'
import { TopBar } from './TopBar'
import { TopTabs } from './TopTabs'

const tabs = [
  { key: 'a', text: 'บ่อ', icon: 'pond' as const },
  { key: 'b', text: 'กราฟ', icon: 'chart' as const },
  { key: 'c', text: 'แจ้งเตือน', icon: 'bell' as const, count: 3 },
  { key: 'd', text: 'ตั้งค่า', icon: 'gear' as const },
]

describe('AppBar', () => {
  it('has a banner, the title as h1 and a subtitle', async () => {
    const { container } = render(<div className="f"><AppBar title="ตั้งเวลาปั๊ม" subtitle="บ่อหลังบ้าน" /></div>)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: /ตั้งเวลาปั๊ม/ })).toBeInTheDocument()
    expect(screen.getByText('บ่อหลังบ้าน')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('back and right slot work, the pond switcher is a button with a down arrow', async () => {
    const onBack = vi.fn()
    const onTitle = vi.fn()
    const { container } = render(
      <div className="f">
        <AppBar title="บ่อหลังบ้าน" left="back" onBack={onBack} onTitle={onTitle} right={<button>ขวา</button>} />
      </div>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
    expect(onBack).toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /บ่อหลังบ้าน/ }))
    expect(onTitle).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'ขวา' })).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no back button when left is null', () => {
    render(<div className="f"><AppBar title="บ่อ" /></div>)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the rounded-square initial Avatar for account left button when accountName is given, and outline user icon otherwise', async () => {
    const onAccount = vi.fn()
    const { container, rerender } = render(
      <div className="f">
        <AppBar title="บ่อหลังบ้าน" left="account" accountName="สมชาย" onAccount={onAccount} />
      </div>,
    )
    const btn = screen.getByRole('button', { name: 'บัญชีของฉัน (สมชาย)' })
    const av = btn.querySelector('.av.s32')
    expect(av).toBeInTheDocument()
    expect(av).toHaveTextContent('ส')
    await userEvent.click(btn)
    expect(onAccount).toHaveBeenCalledOnce()
    expect(await axe(container)).toHaveNoViolations()

    rerender(
      <div className="f">
        <AppBar title="บ่อหลังบ้าน" left="account" onAccount={onAccount} />
      </div>,
    )
    const fallbackBtn = screen.getByRole('button', { name: 'บัญชีของฉัน' })
    const svg = fallbackBtn.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).not.toHaveClass('t-blue')
    expect(svg).toHaveAttribute('width', '22')
    expect(svg).toHaveAttribute('height', '22')
    expect(await axe(container)).toHaveNoViolations()
  })

  it('left="menu" renders menu IconButton with aria-expanded and calls onMenu', async () => {
    const onMenu = vi.fn()
    const { container } = render(
      <div className="f">
        <AppBar title="บ่อ" left="menu" onMenu={onMenu} menuOpen={false} />
      </div>,
    )
    const btn = screen.getByRole('button', { name: 'เปิดเมนู' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(btn)
    expect(onMenu).toHaveBeenCalledTimes(1)
    expect(await axe(container)).toHaveNoViolations()
  })

  it('Drawer side="left" anchors left with data-side attribute', () => {
    render(
      <FRoot theme="light" motion forceLayout="phone">
        <Drawer open onClose={() => {}} title="เมนู" side="left">
          <p>รายการ</p>
        </Drawer>
      </FRoot>,
    )
    expect(screen.getByRole('dialog', { name: 'เมนู' })).toHaveAttribute('data-side', 'left')
  })
})

describe('BottomNav', () => {
  it('is a navigation with one button per tab, the current one has aria-current=page', async () => {
    const { container } = render(<div className="f"><BottomNav tabs={tabs} current="b" onChange={() => {}} /></div>)
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getAllByRole('button')).toHaveLength(4)
    expect(within(nav).getByRole('button', { name: 'กราฟ' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('button', { name: 'บ่อ' })).not.toHaveAttribute('aria-current')
    expect(await axe(container)).toHaveNoViolations()
  })

  it('reports a press with the tab key and shows the count in the name', async () => {
    const onChange = vi.fn()
    render(<div className="f"><BottomNav tabs={tabs} current="a" onChange={onChange} /></div>)
    await userEvent.click(screen.getByRole('button', { name: /แจ้งเตือน/ }))
    expect(onChange).toHaveBeenCalledWith('c')
    expect(screen.getByRole('button', { name: /แจ้งเตือน.*3/ })).toBeInTheDocument()
  })

  it('a locked tab says so in its name and still reports the press', async () => {
    const onChange = vi.fn()
    render(<div className="f"><BottomNav tabs={[{ ...tabs[0], locked: true }]} current="" onChange={onChange} /></div>)
    await userEvent.click(screen.getByRole('button', { name: /เฉพาะเจ้าของร้าน/ }))
    expect(onChange).toHaveBeenCalledWith('a')
  })
})

describe('TopTabs', () => {
  it('renders 4 horizontal tabs with aria-current, count badge, lock label, and passes axe', async () => {
    const onChange = vi.fn()
    const { container } = render(
      <div className="f">
        <TopTabs
          tabs={[
            tabs[0],
            tabs[1],
            { ...tabs[2], count: 3 },
            { ...tabs[3], locked: true },
          ]}
          current="b"
          onChange={onChange}
        />
      </div>,
    )
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getAllByRole('button')).toHaveLength(4)
    expect(within(nav).getByRole('button', { name: 'กราฟ' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('button', { name: /แจ้งเตือน.*3/ })).toBeInTheDocument()
    await userEvent.click(within(nav).getByRole('button', { name: /ตั้งค่า.*เฉพาะเจ้าของร้าน/ }))
    expect(onChange).toHaveBeenCalledWith('d')
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('SaveBar', () => {
  it('holds the primary button and a note', () => {
    render(<div className="f"><SaveBar note="บันทึกแล้วบอร์ดใช้ทันที"><button>บันทึก</button></SaveBar></div>)
    expect(screen.getByRole('button', { name: 'บันทึก' })).toBeInTheDocument()
    expect(screen.getByText('บันทึกแล้วบอร์ดใช้ทันที')).toBeInTheDocument()
  })
})

describe('SideNav, NavItem, SideRail', () => {
  it('SideNav has a named navigation, sections, the current item and a footer', async () => {
    const onClick = vi.fn()
    const { container } = render(
      <div className="f fd">
        <SideNav
          brand="Drum filter"
          sections={[
            { items: [
              { icon: 'pond', text: 'ภาพรวม', current: true, onClick },
              { icon: 'bell', text: 'แจ้งเตือน', count: 3, onClick },
            ] },
            { title: 'บ่อของฉัน', count: 1, items: [{ icon: 'bad', text: 'บ่อหลังบ้าน', detail: 'น้ำร้อน 31.2°', tone: 'bad', onClick }] },
          ]}
          footer={<button>บัญชี</button>}
        />
      </div>,
    )
    const logo = container.querySelector('.logo') as HTMLElement
    expect(logo).toHaveTextContent('Drum filter')
    expect(logo.querySelectorAll('img')).toHaveLength(2)
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getByRole('button', { name: 'ภาพรวม' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('button', { name: /แจ้งเตือน.*3/ })).toBeInTheDocument()
    expect(screen.getByText('บ่อของฉัน')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /บ่อหลังบ้าน.*น้ำร้อน/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'บัญชี' })).toBeInTheDocument()
    await userEvent.click(within(nav).getByRole('button', { name: /แจ้งเตือน/ }))
    expect(onClick).toHaveBeenCalled()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('a pond row detail is red when bad, amber when warn, grey otherwise (the board: subInk)', () => {
    const { container } = render(
      <div className="f fd">
        <NavItem icon="bad" tone="bad" text="บ่อหลังบ้าน" detail="น้ำร้อน 31.2°" onClick={() => {}} />
        <NavItem icon="warn" tone="warn" text="บ่อกลาง" detail="pH ใกล้ขอบ" onClick={() => {}} />
        <NavItem icon="ok" tone="guard" text="บ่อหน้าบ้าน" detail="ทุกค่าปกติ" onClick={() => {}} />
      </div>,
    )
    const det = [...container.querySelectorAll('.ni .rtx > span')]
    expect(det.map((d) => d.className)).toEqual(['nd bad', 'nd warn', 'nd'])
  })

  it('SideFooter, as the board: the shop card with a call button, then the account button with avatar, name and role', async () => {
    const onCall = vi.fn()
    const onAccount = vi.fn()
    const { container } = render(
      <div className="f fd">
        <SideFooter shop={{ name: 'ร้านปลาสวย', detail: 'ร้านที่ดูแล · 02-123-4567', onCall }} account={{ name: 'สมชาย ใจดี', detail: 'ลูกค้า', onClick: onAccount }} />
      </div>,
    )
    expect(container.querySelector('.sbox')).toHaveTextContent('ร้านปลาสวยร้านที่ดูแล · 02-123-4567')
    await userEvent.click(screen.getByRole('button', { name: 'โทรหาร้าน' }))
    expect(onCall).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: /สมชาย ใจดี.*ลูกค้า/ }))
    expect(onAccount).toHaveBeenCalledOnce()
    expect(container.querySelector('.ub .av')).toHaveTextContent('ส')
    expect(await axe(container)).toHaveNoViolations()
  })

  it('SideFooter with only a phone number shows no empty detail line', () => {
    const { container } = render(
      <div className="f fd">
        <SideFooter shop={{ name: '02-123-4567' }} account={{ name: 'สมชาย ใจดี', detail: 'ลูกค้า', onClick: () => {} }} />
      </div>,
    )
    const sbox = container.querySelector('.sbox') as HTMLElement
    expect(sbox).toHaveTextContent('02-123-4567')
    expect(sbox.querySelector('.rtx > span')).toBeNull()
  })

  it('NavItem shows a lock for a locked item', () => {
    render(<div className="f fd"><NavItem icon="shop" text="ร้าน" locked onClick={() => {}} /></div>)
    expect(screen.getByRole('button', { name: /ร้าน.*เฉพาะเจ้าของร้าน/ })).toBeInTheDocument()
  })

  it('SideRail items are icon-only buttons named by aria-label, with a tooltip', async () => {
    const onPond = vi.fn()
    const { container } = render(
      <div className="f fd">
        <SideRail
          items={[
            { icon: 'pond', text: 'ภาพรวม', current: true, onClick: () => {} },
            { icon: 'bell', text: 'แจ้งเตือน', count: 3, onClick: () => {} },
          ]}
          ponds={[{ name: 'บ่อหลังบ้าน', level: 'bad', onClick: onPond }]}
        />
      </div>,
    )
    const nav = screen.getByRole('navigation', { name: 'เมนู' })
    expect(within(nav).getByRole('button', { name: 'ภาพรวม' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('button', { name: 'แจ้งเตือน, 3' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'บ่อหลังบ้าน' }))
    expect(onPond).toHaveBeenCalled()
    // the name also sits in a tooltip that CSS shows on hover and focus
    expect(container.querySelectorAll('.tip').length).toBeGreaterThanOrEqual(3)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('TopBar', () => {
  it('as the board: the search in the bar has no frame (box-shadow none); focus still shows its outline', () => {
    const css = readFileSync('src/styles/f/shell.css', 'utf8')
    expect(css).toMatch(/\.f \.tbsrch \.srch \{[^}]*box-shadow:\s*none/)
    expect(readFileSync('src/styles/f/controls.css', 'utf8')).toMatch(/\.f \.srch:focus-within \{ outline: 2px solid var\(--accent\)/)
  })

  const props = {
    crumbs: [{ text: 'บ่อหลังบ้าน', onClick: () => {} }, { text: 'ภาพรวม' }],
    bell: { count: 2, onClick: () => {}, expanded: false },
    account: { name: 'สมชาย ใจดี', onClick: () => {} },
  }

  it('has the crumbs with the last one current, a bell and an account button', async () => {
    const { container } = render(<div className="f fd"><TopBar {...props} /></div>)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'บ่อหลังบ้าน' })).toBeInTheDocument()
    expect(screen.getByText('ภาพรวม')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: /แจ้งเตือน/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: /สมชาย ใจดี/ })).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('Ctrl K focuses the search field', async () => {
    function Harness() {
      const [q, setQ] = useState('')
      return <div className="f fd"><TopBar {...props} search={{ label: 'ค้นหา', value: q, onChange: setQ, placeholder: 'ค้นหา…', onClear: () => setQ('') }} /></div>
    }
    render(<Harness />)
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('searchbox', { name: 'ค้นหา' })).toHaveFocus()
  })

  it('bell press and account press are reported, and bell uses outline style without tone class', async () => {
    const bell = vi.fn()
    const account = vi.fn()
    render(<div className="f fd"><TopBar {...props} bell={{ count: 0, onClick: bell, expanded: true }} account={{ name: 'ก', onClick: account }} /></div>)
    const bellBtn = screen.getByRole('button', { name: 'แจ้งเตือน' })
    expect(bellBtn.querySelector('svg')).not.toHaveClass('t-blue')
    await userEvent.click(bellBtn)
    await userEvent.click(screen.getByRole('button', { name: /บัญชี/ }))
    expect(bell).toHaveBeenCalled()
    expect(account).toHaveBeenCalled()
  })
})

describe('PageHeader and SettingsLayout', () => {
  it('PageHeader has the h1, a description, actions and tabs', async () => {
    const { container } = render(
      <div className="f fd">
        <PageHeader
          title="บ่อหลังบ้าน"
          description="อัปเดตเมื่อ 8 วินาทีที่แล้ว"
          actions={<button>ดูกราฟ</button>}
          tabs={{ label: 'ส่วนของบ่อ', value: 'o', tabs: [{ value: 'o', text: 'ภาพรวม' }, { value: 'h', text: 'ประวัติ' }], onChange: () => {} }}
        />
      </div>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'บ่อหลังบ้าน' })).toBeInTheDocument()
    expect(screen.getByText('อัปเดตเมื่อ 8 วินาทีที่แล้ว')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ดูกราฟ' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'ภาพรวม' })).toHaveAttribute('aria-selected', 'true')
    expect(await axe(container)).toHaveNoViolations()
  })

  it('SettingsNav items are category items, SettingsCard is a labelled section with a footer', async () => {
    const { container } = render(
      <div className="f fd">
        <SettingsLayout
          nav={<SettingsNav sections={[{ title: 'ปั๊ม', items: [{ icon: 'pump', text: 'ตั้งเวลาปั๊ม', current: true, tone: 'pump', onClick: () => {} }] }]} />}
        >
          <SettingsCard title="ตั้งเวลาปั๊ม" description="ปั๊มเปิดตามเวลา" footer={<><button>บันทึก</button><button>ยกเลิก</button></>}>
            <p>ฟอร์ม</p>
          </SettingsCard>
        </SettingsLayout>
      </div>,
    )
    expect(screen.getByRole('navigation', { name: 'หมวดตั้งค่า' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ตั้งเวลาปั๊ม' })).toHaveAttribute('aria-current', 'page')
    const card = screen.getByRole('region', { name: 'ตั้งเวลาปั๊ม' })
    expect(within(card).getByRole('heading', { level: 2, name: 'ตั้งเวลาปั๊ม' })).toBeInTheDocument()
    // save first, then cancel
    const buttons = within(card).getAllByRole('button').map((b) => b.textContent)
    expect(buttons).toEqual(['บันทึก', 'ยกเลิก'])
    expect(await axe(container)).toHaveNoViolations()
  })

  it('SettingsHubSection, SettingsHubCard, SettingsBackBar, and SettingsSplit render accessibly', async () => {
    const onClick = vi.fn()
    const onBack = vi.fn()
    const { container } = render(
      <div className="f fd">
        <div className="set-wrap">
          <SettingsHubSection title="บ่อ · บ่อหน้าบ้าน" cols={3}>
            <SettingsHubCard icon="temp" tone="temp" title="ช่วงปกติของน้ำ" detail="24–28° · pH 7.0–8.2" onClick={onClick} />
            <SettingsHubCard icon="phone" tone="blue" title="เบอร์โทร" detail="089-876-5432" onClick={onClick} />
            <SettingsHubCard icon="logout" tone="bad" title="ออกจากระบบ" detail="somchai@test" danger onClick={onClick} />
          </SettingsHubSection>
          <SettingsBackBar label="กลับไปหน้าตั้งค่า" onBack={onBack} actions={<button type="button">สลับบ่อ</button>} />
          <SettingsSplit icon="temp" tone="temp" title="ช่วงปกติของน้ำ" description="คำอธิบาย" back={{ label: 'กลับ', onBack }}>
            <SettingsCard title="ช่วงปกติของน้ำ" hideHeading footer={<button type="button">บันทึก</button>}>
              <p>ฟอร์ม</p>
            </SettingsCard>
          </SettingsSplit>
        </div>
      </div>,
    )
    expect(screen.getByRole('region', { name: 'บ่อ · บ่อหน้าบ้าน' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /ช่วงปกติของน้ำ/ }))
    expect(onClick).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'กลับไปหน้าตั้งค่า' }))
    expect(onBack).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'กลับ' }))
    expect(onBack).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading', { level: 1, name: 'ช่วงปกติของน้ำ' })).toBeInTheDocument()
    const card = screen.getByRole('region', { name: 'ช่วงปกติของน้ำ' })
    expect(within(card).queryByRole('heading', { name: 'ช่วงปกติของน้ำ' })).toBeNull()
    expect(container.querySelector('.set-live')).toBeNull()
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('shell.css', () => {
  const css = readFileSync('src/styles/f/shell.css', 'utf8')

  it('the skip link is a 44 tall tap area, its words centred', () => {
    const skip = css.match(/\.f \.skip\s*\{([^}]*)\}/)![1]
    expect(skip).toMatch(/min-height:\s*2\.75rem/)
    expect(skip).toMatch(/align-items:\s*center/)
  })

  it('fences every rule under .f and never lays out with a width media query', () => {
    const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
    const noKeyframes = noComments.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '')
    const selectors = noKeyframes.match(/(^|\})\s*[^{}@]+\{/g) ?? []
    for (const s of selectors) {
      for (const part of s.replace(/^\}/, '').replace(/\{$/, '').split(',')) expect(part.trim()).toMatch(/^\.f\b/)
    }
    expect(css).not.toMatch(/@media[^{]*(max-width|min-width)/)
  })

  it('docked bars are opaque (only floating pill .f .nav blurs) and sit under the popover (z-index below 20)', () => {
    const zs = [...css.matchAll(/z-index:\s*(\d+)/g)].map((m) => Number(m[1]))
    expect(zs.length).toBeGreaterThan(0)
    for (const z of zs) expect(z).toBeLessThan(20)
    const withoutFloatingNav = css.replace(/\.f \.nav\s*\{[^}]*\}/, '')
    expect(withoutFloatingNav).not.toMatch(/backdrop-filter/)
  })

  it('the SettingsCard footer has no line above it (board .setc)', () => {
    const ft = css.match(/\.f \.scft\s*\{([^}]*)\}/)![1]
    expect(ft).not.toMatch(/border/)
    expect(ft).toMatch(/margin-top:\s*1\.25rem/)
  })

  it('a subtitle shows under the title but the heading is still named by the title alone', () => {
    render(<div className="f"><AppBar title="ปั๊มน้ำ" subtitle="บ่อหน้าบ้าน" /></div>)
    expect(screen.getByRole('heading', { level: 1, name: 'ปั๊มน้ำ' })).toHaveTextContent('ปั๊มน้ำบ่อหน้าบ้าน')
  })

  it('the AppBar subtitle sits under the title, not beside it', () => {
    expect(css).toMatch(/\.f \.atitle\s*\{[^}]*flex-direction:\s*column/)
  })

  it('the rail tooltip uses tooltip-bg and shows on hover and on focus', () => {
    expect(css).toMatch(/\.f \.rail \.tip\s*\{[^}]*var\(--tooltip-bg\)/)
    expect(css).toMatch(/\.ri:hover \.tip/)
    expect(css).toMatch(/\.ri:focus-visible \.tip/)
  })
})
