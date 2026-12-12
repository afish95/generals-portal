'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

/** Doherty threshold: the moment someone taps a link to another screen, a thin bar starts across the top,
 *  so the tap answers in well under 400 ms even when the next screen takes longer. */
export default function NavProgress() {
  const pathname = usePathname()
  const [on, setOn] = useState(0)

  useEffect(() => setOn(0), [pathname])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return
      let url: URL
      try {
        url = new URL(a.href, location.href)
      } catch {
        return
      }
      if (url.origin !== location.origin || url.pathname === location.pathname) return
      setOn((n) => n + 1)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setOn(0), 8000) // never hang around
    return () => clearTimeout(t)
  }, [on])

  if (!on) return null
  return (
    <div className="fixed top-0 left-0 right-0 z-[90] h-[3px] pointer-events-none" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div key={on} className="gen-nav h-full bg-[#1746b8] rounded-r-full shadow-[0_0_8px_rgba(23,70,184,0.6)]" />
    </div>
  )
}
