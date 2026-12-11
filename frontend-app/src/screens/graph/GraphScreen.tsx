// Board ค1 and ค2: the graph tab. One screen with two views (water quality, power) and a time range.
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { RANGES, type RangeId } from '@/domain/history'
import { askedPond, useCurrentPond } from '@/pond/useCurrentPond'
import { useSession } from '@/app/session'
import { pondName } from '@/tb/queries'
import { LoadError, Splash } from '@/app/theme'
import { BottomNav } from '@/ui/legacy/BottomNav'
import { Button } from '@/ui/legacy/Button'
import { Icon } from '@/ui/legacy/Icon'
import { Phrases } from '@/ui/Phrases'
import { PondSwitch } from '@/screens/legacy/pond/PondSwitch'
import { PowerGraph } from './PowerGraph'
import { WaterGraph } from './WaterGraph'

const RANGE_KEY = 'fp.range'
const RANGE_IDS = Object.keys(RANGES) as RangeId[]

function savedRange(): RangeId {
  try {
    const r = sessionStorage.getItem(RANGE_KEY)
    return RANGE_IDS.find((id) => id === r) ?? '24h'
  } catch {
    return '24h'
  }
}

export function GraphScreen({ kind }: { kind: 'water' | 'power' }) {
  const { pathname, state } = useLocation()
  const { pond, ponds, loading, error, retry, choose } = useCurrentPond(askedPond(state))
  const { signOut } = useSession()
  const navigate = useNavigate()
  const [range, setRange] = useState<RangeId>(savedRange)
  const [switching, setSwitching] = useState(false)

  const pick = (id: RangeId) => {
    setRange(id)
    try {
      sessionStorage.setItem(RANGE_KEY, id)
    } catch {
      // the choice is just not remembered
    }
  }

  if (error) return <main className="body" style={{ flex: 1 }}><LoadError title="โหลดรายการบ่อไม่สำเร็จ" onRetry={retry} /></main>
  if (loading) return <Splash />
  if (!pond) {
    return (
      <>
        <main className="body" style={{ flex: 1 }}>
          <div className="empty">
            <h2>ยังไม่มีบ่อในบัญชีนี้ ติดต่อผู้ติดตั้ง</h2>
            <p>เมื่อผู้ติดตั้งผูกบ่อกับบัญชีของคุณแล้ว บ่อจะขึ้นที่นี่เอง</p>
            <Button variant="secondary" onClick={signOut}>ออกจากระบบ</Button>
          </div>
        </main>
        <BottomNav current="graph" />
      </>
    )
  }

  const name = pondName(pond)
  return (
    <>
      <header className="top">
        <div className="nm">
          <b role="heading" aria-level={1}>กราฟ</b>
          {ponds.length > 1 ? (
            <button
              type="button"
              onClick={() => setSwitching(true)}
              aria-label={`${name} มี ${ponds.length} บ่อในบัญชี แตะเพื่อเลือกบ่อ`}
              style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 48, fontSize: '.9375rem', color: 'var(--ink2)', textAlign: 'left' }}
            >
              <span><Phrases text={name} /></span>
              <Icon name="chevd" size={22} />
            </button>
          ) : (
            <small><Phrases text={name} /></small>
          )}
        </div>
      </header>
      <main className="body">
        <div className="seg" role="tablist" aria-label="เลือกข้อมูล">
          <button type="button" role="tab" aria-selected={kind === 'water'} className={kind === 'water' ? 'on' : undefined} onClick={() => navigate('/graph', { state: { pondId: pond.id } })}>
            <Icon name="drop" size={20} />คุณภาพน้ำ
          </button>
          <button type="button" role="tab" aria-selected={kind === 'power'} className={kind === 'power' ? 'on' : undefined} onClick={() => navigate('/graph/power', { state: { pondId: pond.id } })}>
            <Icon name="zap" size={20} />ไฟฟ้า
          </button>
        </div>
        <div className="chips" role="radiogroup" aria-label="ช่วงเวลา">
          {RANGE_IDS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={id === range} className={id === range ? 'chip2 on' : 'chip2'} onClick={() => pick(id)}>
              {RANGES[id].label}
            </button>
          ))}
        </div>
        {kind === 'water' ? <WaterGraph deviceId={pond.id} range={range} /> : <PowerGraph deviceId={pond.id} range={range} />}
      </main>
      <BottomNav current="graph" />
      <PondSwitch open={switching} onClose={() => setSwitching(false)} ponds={ponds} current={pond.id} to={() => pathname} onPick={choose} />
    </>
  )
}
