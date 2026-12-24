'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { RotateCw } from 'lucide-react'
import { isOnline, isSaving } from '@/lib/offline'

const BUILD = process.env.NEXT_PUBLIC_BUILD || ''
const TRIED = 'generals.updateTried'
/** Half-done work left this long is old enough to refresh over */
const STALE = 2 * 60 * 60 * 1000
/** Screens where a tap alone can start something that isn't saved yet (workouts, builders) */
const WORK = /^\/(training|office)/

/**
 * Keeps phones on the newest version. The home-screen app stays open for days, so it would otherwise keep running old code.
 * Checks when the app is opened or brought back, and when changing screens, then refreshes by itself. It never does that over
 * an open full-screen page, typed text, a workout or a builder: those get a small "New Version" button instead.
 */
export default function AppUpdate({ hold }: { hold: boolean }) {
  const pathname = usePathname()
  const [next, setNext] = useState<string | null>(null)
  const st = useRef({ dirtyAt: 0, tapped: false, last: 0, next: null as string | null, hold })
  useEffect(() => {
    st.current.hold = hold
  }, [hold])

  const tryRefresh = useCallback(() => {
    const s = st.current
    if (!s.next || s.hold || s.tapped || document.visibilityState !== 'visible' || !isOnline() || isSaving()) return
    if (s.dirtyAt && Date.now() - s.dirtyAt < STALE) return
    if (covered()) return
    // once per version, so a slow connection serving the saved copy can't loop
    try {
      if (sessionStorage.getItem(TRIED) === s.next) return
      sessionStorage.setItem(TRIED, s.next)
    } catch {
      return
    }
    window.location.reload()
  }, [])

  const check = useCallback(async () => {
    const s = st.current
    if (!BUILD || document.visibilityState !== 'visible' || !isOnline()) return
    if (!s.next && Date.now() - s.last > 20_000) {
      s.last = Date.now()
      try {
        const r = await fetch('/api/version', { cache: 'no-store' })
        const v = r.ok ? ((await r.json()) as { v?: string }).v : ''
        if (v && v !== BUILD) {
          s.next = v
          setNext(v)
        }
      } catch {}
    }
    tryRefresh()
  }, [tryRefresh])

  useEffect(() => {
    const s = st.current
    const onTap = () => {
      s.tapped = true
      if (WORK.test(window.location.pathname)) s.dirtyAt = Date.now()
    }
    const onType = (e: Event) => {
      const t = e.target
      if (t instanceof HTMLInputElement && t.type === 'search') return
      s.dirtyAt = Date.now()
    }
    const onBack = () => {
      if (document.visibilityState !== 'visible') return
      s.tapped = false
      check()
    }
    document.addEventListener('pointerdown', onTap, true)
    document.addEventListener('input', onType, true)
    document.addEventListener('visibilitychange', onBack)
    window.addEventListener('online', onBack)
    // someone who leaves it open: look now and then, so the button can show
    const t = setInterval(check, 10 * 60 * 1000)
    return () => {
      document.removeEventListener('pointerdown', onTap, true)
      document.removeEventListener('input', onType, true)
      document.removeEventListener('visibilitychange', onBack)
      window.removeEventListener('online', onBack)
      clearInterval(t)
    }
  }, [check])

  // opening the app, and each new screen: nothing has been started on it yet
  useEffect(() => {
    st.current.tapped = false
    const t = setTimeout(check, 400)
    return () => clearTimeout(t)
  }, [pathname, check])

  if (!next) return null
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="fixed left-1/2 -translate-x-1/2 z-30 h-10 px-4 rounded-full bg-[#0b1c4d] text-white text-[13px] font-extrabold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap"
      style={{ bottom: 'calc(max(env(safe-area-inset-bottom), 10px) + 88px)' }}
    >
      <RotateCw className="w-4 h-4" /> New Version · Tap to Refresh
    </button>
  )
}

/** A full-screen page, sheet or pop-up is open, or a field is being typed in */
function covered() {
  if (document.body.style.position === 'fixed' || document.querySelector('[role=dialog],[aria-modal=true]')) return true
  const a = document.activeElement
  if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) return true
  for (let n = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2); n && n !== document.body; n = n.parentElement)
    if (getComputedStyle(n).position === 'fixed') return true
  return false
}
