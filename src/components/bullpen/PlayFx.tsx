'use client'

import { useEffect, useRef, useState } from 'react'
import { drawPlay, playLen, totalLen, type Play } from '@/lib/ballparkFx'
import ScoreBug, { type Bug } from './ScoreBug'

/** Full-screen play, like a video game. Tap to skip. */
export default function PlayFx({ play, before, after, names, limit, notes, onDone }: { play: Play; before: Bug; after: Bug; names: [string, string]; limit: number; notes?: [string, string]; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone)
  const [landed, setLanded] = useState(false)
  const [half, setHalf] = useState(false)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return done.current()
    let W = 0
    let H = 0
    let most = 2
    // the phone can be turned mid-play
    const size = () => {
      W = window.innerWidth
      H = window.innerHeight
      // sharp on phones, a little softer on big tablets so it stays smooth
      const dpr = Math.max(1, Math.min(most, window.devicePixelRatio || 1, Math.sqrt(2_400_000 / (W * H))))
      cv.width = W * dpr
      cv.height = H * dpr
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    size()
    window.addEventListener('resize', size)
    // motion turned off on this phone: one still picture of the result
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const end = still ? 1.4 : totalLen(play)
    const score = play.kind === 'HR' ? 3.6 : play.kind === 'OUT' ? 0.8 : 1.2
    let raf = 0
    let n = 0
    let at = 0
    let t0 = 0
    const frame = (now: number) => {
      if (!t0) t0 = now
      const t = (now - t0) / 1000
      // an older phone falling behind: draw a little softer so it stays smooth
      if (++n === 3) at = now
      if (n === 9 && most > 1 && (now - at) / 6 > 24) {
        most = 1
        size()
      }
      if (t >= end) return done.current()
      if (still || t > score) setLanded(true)
      if (!still && (play.next || play.final) && t > playLen(play)) setHalf(true)
      drawPlay(c, W, H, play, still ? playLen(play) - 0.1 : t)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', size)
    }
  }, [play])
  return (
    <div className="fixed inset-0 z-[80] bg-[#3aa0ea] cursor-pointer" onClick={onDone} role="dialog" aria-modal="true" aria-label="Tap to skip">
      <canvas ref={ref} className="absolute inset-0 w-full h-full" />
      <div className="gen-bug absolute inset-x-3 max-w-lg mx-auto" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 28px)' }}>
        {!half && <ScoreBug s={landed ? after : before} names={names} limit={limit} notes={notes} big />}
      </div>
    </div>
  )
}
