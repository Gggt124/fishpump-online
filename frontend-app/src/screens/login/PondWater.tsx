import { useEffect, useRef, useState } from 'react'
import { startWater, type Water } from './water'

/** The koi photo with living water; a still photo when motion is reduced or WebGL is missing. */
export function PondWater({ still, onTap }: { still: boolean; onTap?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const water = useRef<Water | null>(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    if (still || !canvas.current) return
    water.current = startWater(canvas.current, '/koi.jpg', () => setLive(true))
    return () => {
      water.current?.stop()
      water.current = null
      setLive(false)
    }
  }, [still])

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    water.current?.drop(e.clientX - r.left, e.clientY - r.top, 1)
    onTap?.()
  }

  return (
    <div className="pw" onPointerDown={onPointerDown} aria-hidden="true">
      <img className="still" src="/koi.jpg" alt="" style={{ opacity: live ? 0 : 1 }} />
      {!still && typeof WebGLRenderingContext !== 'undefined' && <canvas ref={canvas} />}
    </div>
  )
}
