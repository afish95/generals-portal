'use client'

import Link from 'next/link'
import { useEffect, useState, type ComponentType } from 'react'

type Tab = { href: string; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }

/**
 * iOS-style "liquid glass" tab bar (Coach, Dec 16): a frosted light pill floating over the page, with a soft gray capsule
 * behind the active tab. Tapping a tab slides the capsule there right away and it swells like a lens on the way, then settles.
 */
export default function GlassTabBar({ tabs, pathname }: { tabs: Tab[]; pathname: string }) {
  const activeIdx = Math.max(
    0,
    tabs.findIndex((t) => (t.href === '/' ? pathname === '/' : pathname.startsWith(t.href)))
  )
  // the capsule moves on tap (before the next screen loads), then follows the real page
  const [pending, setPending] = useState<number | null>(null)
  const [lens, setLens] = useState(0)
  useEffect(() => setPending(null), [pathname])
  const idx = pending ?? activeIdx
  const n = tabs.length
  return (
    <div className="pointer-events-auto relative rounded-full p-1.5 bg-[rgba(250,250,252,0.92)] backdrop-blur-3xl backdrop-saturate-[1.8] border border-white ring-1 ring-slate-900/[0.06] shadow-[0_10px_30px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]">
      {/* sliding capsule */}
      <span
        aria-hidden
        className="absolute top-1.5 bottom-1.5 rounded-full pointer-events-none transition-[left] duration-[520ms] ease-[cubic-bezier(0.34,1.45,0.5,1)]"
        style={{ left: `calc(6px + ${idx} * (100% - 12px) / ${n})`, width: `calc((100% - 12px) / ${n})` }}
      >
        <span key={lens} className={`block h-full w-full rounded-full bg-slate-900/[0.07] ${lens ? 'gen-lens' : ''}`} />
      </span>
      <div className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {tabs.map((t, i) => {
          const on = i === idx
          const Icon = t.icon
          return (
            <Link
              key={t.href}
              href={t.href}
              onClick={() => {
                if (i !== idx) {
                  setPending(i)
                  setLens((x) => x + 1)
                }
              }}
              aria-current={on ? 'page' : undefined}
              className={`relative min-h-[52px] rounded-full flex flex-col items-center justify-center gap-0.5 ${on ? 'text-[#1746b8]' : 'text-slate-800'}`}
            >
              <span className={`transition-transform duration-300 ${on ? 'scale-110' : ''}`}>
                <Icon className={`w-[22px] h-[22px] ${on ? '[&_*]:fill-[#1746b8]/15' : ''}`} strokeWidth={on ? 2.3 : 1.9} />
              </span>
              <span className={`text-[10.5px] leading-none whitespace-nowrap ${on ? 'font-bold' : 'font-medium'}`}>{t.label}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
