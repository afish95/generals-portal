'use client'

import { useEffect, useRef } from 'react'
import { STOP, drawGolf, type BallAt } from '@/lib/golfFx'

/** A hole on the course, filling its box. With a new ball it plays the shot, then holds still. */
export default function GolfScene({ hole, balls, rest = false, strip = false, still = false, party = false, mid }: { hole: number; balls?: BallAt[]; /** the balls are already down */ rest?: boolean; strip?: boolean; still?: boolean; party?: boolean; mid?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const key = JSON.stringify(balls ?? [])
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    const list = JSON.parse(key) as BallAt[]
    let W = 0
    let H = 0
    let most = 2
    let raf = 0
    let n = 0
    let t0 = 0
    let mark = 0
    const calm = still || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const shot = list.length > 0 && !rest
    const paint = (t: number) => W && H && drawGolf(c, W, H, { hole, t, balls: list, rest: rest || calm, strip, mid, party: party ? (calm ? 5 : t) : undefined })
    const size = () => {
      W = cv.clientWidth
      H = cv.clientHeight
      const dpr = Math.max(1, Math.min(most, window.devicePixelRatio || 1, Math.sqrt(2_200_000 / Math.max(1, W * H))))
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    // between shots a strip is a picture, so it costs the phone nothing
    const over = strip ? (shot ? STOP + 1 : 0) : Infinity
    let last = over
    const frame = (now: number) => {
      if (!t0) t0 = now
      // an older phone falling behind: draw a little softer so it stays smooth
      if (++n === 3) mark = now
      if (n === 9 && most > 1 && (now - mark) / 6 > 24) {
        most = 1
        size()
      }
      last = (now - t0) / 1000
      paint(last)
      if (last < over) raf = requestAnimationFrame(frame)
    }
    size()
    if (calm || over === 0) paint(over === 0 ? 0 : 9)
    else raf = requestAnimationFrame(frame)
    const ro = new ResizeObserver(() => {
      if (cv.clientWidth === W && cv.clientHeight === H) return
      size()
      if (calm || strip) paint(calm ? 9 : last === Infinity ? 0 : last)
    })
    ro.observe(cv)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [hole, key, rest, strip, still, party, mid])
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 w-full h-full" />
}
