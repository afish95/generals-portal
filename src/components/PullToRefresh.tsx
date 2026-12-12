'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'

const TRIGGER = 72

/** Is this touch inside something that should keep its own scroll (a sheet, a scrolled list)? Then don't refresh. */
function blocked(target: EventTarget | null) {
  let el = target instanceof Element ? target : null
  while (el && el !== document.body) {
    if (el instanceof HTMLElement) {
      if (el.scrollTop > 0) return true
      const cs = getComputedStyle(el)
      // full-screen sheets and editors: pulling there must never reload and lose edits
      if (cs.position === 'fixed' && el.offsetHeight > window.innerHeight * 0.6) return true
    }
    el = el.parentElement
  }
  return false
}

/** Rubber band: move the page (not the fixed header/footer) with resistance, then let it spring back (CSS .gen-band). */
function band(px: number, dragging: boolean) {
  const page = document.getElementById('gen-page')
  if (!page) return
  page.dataset.dragging = dragging ? 'true' : 'false'
  page.style.translate = px ? `0 ${px}px` : ''
}
/** Resistance: the further you pull, the less it moves (feels like stretching, never a hard stop) */
const rubber = (d: number, max = 90) => max * (1 - 1 / (d / max + 1))

/** Pull down at the top of any screen to reload the app (phones and tablets); at the bottom the page stretches and springs back. */
export default function PullToRefresh() {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const start = useRef<number | null>(null)
  const pullRef = useRef(0)
  const bottom = useRef<number | null>(null)

  useEffect(() => {
    const atBottom = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
    const onStart = (e: TouchEvent) => {
      bottom.current = null
      if (e.touches.length !== 1 || blocked(e.target)) return (start.current = null)
      if (window.scrollY <= 0) start.current = e.touches[0].clientY
      else {
        start.current = null
        if (atBottom()) bottom.current = e.touches[0].clientY
      }
    }
    const onMove = (e: TouchEvent) => {
      if (bottom.current != null) {
        const up = bottom.current - e.touches[0].clientY
        band(up > 0 && atBottom() ? -rubber(up, 70) : 0, true)
        return
      }
      if (start.current == null) return
      const dy = e.touches[0].clientY - start.current
      if (dy <= 0 || window.scrollY > 0) {
        pullRef.current = 0
        setPull(0)
        band(0, true)
        return
      }
      const d = Math.min(120, dy * 0.5)
      pullRef.current = d
      setPull(d)
      band(rubber(dy, 80), true)
    }
    const onEnd = () => {
      if (bottom.current != null) {
        bottom.current = null
        band(0, false)
        return
      }
      if (start.current == null) return
      start.current = null
      band(0, false)
      if (pullRef.current >= TRIGGER) {
        setRefreshing(true)
        setPull(TRIGGER)
        window.location.reload()
      } else {
        pullRef.current = 0
        setPull(0)
      }
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  if (pull <= 0 && !refreshing) return null
  const ready = pull >= TRIGGER
  return (
    <div className="fixed left-0 right-0 z-[60] flex justify-center pointer-events-none" style={{ top: `calc(env(safe-area-inset-top) + ${Math.max(8, pull - 24)}px)` }}>
      <div className={`w-10 h-10 rounded-full shadow-lg flex items-center justify-center transition-colors ${ready ? 'bg-[#1746b8] text-white' : 'bg-white text-[#1746b8]'}`}>
        <RefreshCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }} />
      </div>
    </div>
  )
}
