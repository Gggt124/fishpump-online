import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { TEXT_SCALE } from '@/settings/display'
import { MotionOverride } from '@/settings/motionOverride'
import { Checkbox } from '@/ui/Checkbox'
import { Segmented } from '@/ui/Segmented'
import { FRoot } from './FRoot'
import { Sections, ShortFormPage } from './devUi.sections'
import './devUi.css'

type Look = { theme: 'light' | 'dark'; big: boolean; still: boolean; layout: 'phone' | 'desk' | 'auto' }

/** The first look comes from the address (`?theme=dark&layout=desk|auto&text=large&motion=off`, and `page=form` for the
 *  short form page alone), so a screenshot can ask for it.
 *  After that the toolbar keeps it in state: a router navigation would trip the leave-prompt demo's blocker. */
function firstLook(q: URLSearchParams): Look {
  return {
    theme: q.get('theme') === 'dark' ? 'dark' : 'light',
    big: q.get('text') === 'large',
    still: q.get('motion') === 'off',
    layout: q.get('layout') === 'desk' ? 'desk' : q.get('layout') === 'auto' ? 'auto' : 'phone',
  }
}

/** Doc 2 section 12: every F part in every state, in the F-System board's order, development builds only.
 *  Its own FRoot (never inside the old .ph); the phone/desk toggle forces the layout and frames the gallery 390 or 1440 wide. */
export function DevUi() {
  const [q] = useSearchParams()
  const [look, setLook] = useState(() => firstLook(q))
  const page = q.get('page')
  const set = (patch: Partial<Look>) => setLook((l) => ({ ...l, ...patch }))

  // ตัวหนังสือใหญ่ is the same root font size the app sets for TEXT_SCALE.large; the old value comes back after
  useEffect(() => {
    if (!look.big) return
    const root = document.documentElement
    const before = root.style.fontSize
    root.style.fontSize = TEXT_SCALE.large
    return () => {
      root.style.fontSize = before
    }
  }, [look.big])

  // ?page=form: a short FormFrame as a whole page (no toolbar, no frame), to check the phone SaveBar sits at the bottom
  if (page === 'form') {
    return (
      <FRoot theme={look.theme} motion={!look.still} forceLayout={look.layout === 'auto' ? undefined : look.layout}>
        <ShortFormPage rows={Number(q.get('rows')) || undefined} />
      </FRoot>
    )
  }

  return (
    <FRoot theme={look.theme} motion={!look.still} forceLayout={look.layout === 'auto' ? undefined : look.layout}>
      <div className="ui-page">
        <div className="ui-bar" role="toolbar" aria-label="หน้าตาของหน้านี้">
          <b className="ui-brand">/_ui</b>
          <div className="ui-tool">
            <Segmented
              label="สี"
              value={look.theme}
              options={[
                { value: 'light', text: 'สว่าง', icon: 'sun', tone: 'warn' },
                { value: 'dark', text: 'มืด', icon: 'moon', tone: 'cool' },
              ]}
              onChange={(theme) => set({ theme })}
            />
          </div>
          <div className="ui-tool">
            <Segmented
              label="ขนาดจอ"
              value={look.layout}
              options={[
                { value: 'phone', text: 'มือถือ 390', icon: 'phone2', tone: 'blue' },
                { value: 'desk', text: 'คอม 1440', icon: 'cpu', tone: 'blue' },
                { value: 'auto', text: 'ตามจอ', icon: 'cpu', tone: 'blue' },
              ]}
              onChange={(layout) => set({ layout })}
            />
          </div>
          <Checkbox label="ตัวหนังสือใหญ่" checked={look.big} onChange={(big) => set({ big })} />
          <Checkbox label="ปิดภาพขยับ" checked={look.still} onChange={(still) => set({ still })} />
        </div>
        <div className="ui-frame" data-w={look.layout === 'phone' ? 390 : look.layout === 'desk' ? 1440 : 'auto'}>
          {/* ปิดภาพขยับ stops the JS motion too (Ticker, pulse), not only the CSS --m */}
          <MotionOverride.Provider value={!look.still}>
            <Sections />
          </MotionOverride.Provider>
        </div>
      </div>
    </FRoot>
  )
}
