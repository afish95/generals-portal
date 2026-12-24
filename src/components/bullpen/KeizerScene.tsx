'use client'

import { useEffect, useRef } from 'react'
import { drawKeizer } from '@/lib/keizerFx'

/** The stadium, filling its box. A strip only moves when he slips; full screen it keeps drifting. */
export default function KeizerScene({ slip, from, win = false, strip = false, still = false, mid, className = '' }: { slip: number; /** start here and slide to slip */ from?: number; win?: boolean; strip?: boolean; still?: boolean; mid?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const at = useRef(from ?? slip)
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    let W = 0
    let H = 0
    let most = 2
    let raf = 0
    let n = 0
    let t0 = 0
    let mark = 0
    const calm = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = at.current
    const paint = (t: number) => {
      const k = calm ? 1 : Math.min(1, Math.max(0, t - (strip ? 0 : 0.5)) / (strip ? 0.7 : 1.3))
      at.current = start + (slip - start) * (1 - (1 - k) ** 3)
      if (W && H) drawKeizer(c, W, H, { slip: at.current, t: calm ? 6 : t, win: win ? (calm ? 7 : t) : undefined, strip, mid })
      return k < 1
    }
    const size = () => {
      W = cv.clientWidth
      H = cv.clientHeight
      const dpr = Math.max(1, Math.min(most, window.devicePixelRatio || 1, Math.sqrt(2_200_000 / Math.max(1, W * H))))
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const frame = (now: number) => {
      if (!t0) t0 = now
      // an older phone falling behind: draw a little softer so it stays smooth
      if (++n === 3) mark = now
      if (n === 9 && most > 1 && (now - mark) / 6 > 24) {
        most = 1
        size()
      }
      const more = paint((now - t0) / 1000)
      if (more || !strip) raf = requestAnimationFrame(frame)
    }
    size()
    if (calm) paint(9)
    else raf = requestAnimationFrame(frame)
    const ro = new ResizeObserver(() => {
      if (cv.clientWidth === W && cv.clientHeight === H) return
      size()
      if (calm || strip) paint(9)
    })
    ro.observe(cv)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [slip, win, strip, still, mid])
  return <canvas ref={ref} aria-hidden="true" className={`absolute inset-0 w-full h-full ${className}`} />
}
