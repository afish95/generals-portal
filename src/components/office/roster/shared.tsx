'use client'

import { useBackClose } from '@/lib/backNav'
import { CloseX } from '@/components/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { slideTab } from '@/lib/tabSlide'
import type { Group, GroupCategory, Profile } from '@/lib/training'

export type Member = { group_id: number; athlete_id: string }

export const CAT_STYLE: Record<GroupCategory, string> = {
  Team: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Trip: 'bg-amber-50 text-amber-800 border-amber-200',
  Position: 'bg-sky-50 text-sky-700 border-sky-200',
  Status: 'bg-rose-50 text-rose-700 border-rose-200',
  Workout: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Focus: 'bg-violet-50 text-violet-700 border-violet-200',
  Custom: 'bg-slate-100 text-slate-700 border-slate-200',
}

export const catOf = (g: Group): GroupCategory => (g.category as GroupCategory) || 'Custom'

export function TagChip({ group, active = true, onClick, small = false }: { group: Group; active?: boolean; onClick?: () => void; small?: boolean }) {
  const cls = active ? CAT_STYLE[catOf(group)] : 'bg-white text-slate-400 border-slate-200 border-dashed'
  const size = small ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'
  const inner = (
    <>
      {group.name}
      {group.has_chat && <MessageSquare className={small ? 'w-2.5 h-2.5' : 'w-3 h-3'} aria-label="Has a chat channel" />}
    </>
  )
  if (!onClick) return <span className={`inline-flex items-center gap-1 rounded-full border font-extrabold whitespace-nowrap ${size} ${cls}`}>{inner}</span>
  return (
    <button type="button" onClick={onClick} className={`inline-flex items-center gap-1 rounded-full border font-extrabold whitespace-nowrap cursor-pointer ${size} ${cls}`}>
      {inner}
    </button>
  )
}

export const POSITION_LABEL: Record<string, string> = {
  pitcher: 'PO',
  two_way: '2-Way',
  hitter: 'Hitter',
  catcher: 'Catcher',
  infield: 'Infield',
  outfield: 'Outfield',
  coach: 'Coach',
}

export function initials(name: string) {
  return name
    .replace(/^Coach\s+/, '')
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function Avatar({ person, size = 'md' }: { person: Profile; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-8 h-8 text-[11px]' : 'w-10 h-10 text-sm'
  const color = person.role === 'coach' ? 'bg-[#113694] text-white' : 'bg-blue-50 text-[#1746b8]'
  return <div className={`${dim} ${color} rounded-full font-extrabold flex items-center justify-center shrink-0`}>{initials(person.full_name)}</div>
}

export function NoLoginBadge() {
  return <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-extrabold uppercase tracking-wide align-middle">No Login</span>
}

/** Secondary navigation inside one Coach Office area. */
export function SubTabs<T extends string>({ tabs, active, onChange }: { tabs: { key: T; label: string; count?: number }[]; active: T; onChange: (k: T) => void }) {
  // ESPN-style: the underline glides to the tapped tab, the bar keeps it in view, and the page slides (src/lib/tabSlide.ts)
  const bar = useRef<HTMLDivElement>(null)
  const [line, setLine] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(active)}"]`)
    if (!el) return
    setLine({ x: el.offsetLeft, w: el.offsetWidth })
    el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [active, tabs.length])
  const keys = tabs.map((t) => t.key)
  return (
    <div ref={bar} data-still className="relative flex gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-b border-slate-200 mb-4 lg:mb-3 -mx-1 px-1">
      {tabs.map((t) => (
        <button
          key={t.key}
          data-key={t.key}
          type="button"
          onClick={() => slideTab(keys, active, t.key, onChange)}
          className={`px-3 py-2.5 lg:py-2 text-sm font-extrabold whitespace-nowrap -mb-px cursor-pointer transition-colors ${
            active === t.key ? 'text-[#1746b8]' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 text-[10px] font-bold text-slate-400">{t.count}</span>}
        </button>
      ))}
      {line && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 h-0.5 rounded-full bg-[#1746b8] transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,0.8,0.2,1)] motion-reduce:transition-none"
          style={{ left: 0, width: line.w, transform: `translateX(${line.x}px)` }}
        />
      )}
    </div>
  )
}

export function SheetFrame({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode }) {
  useBackClose(onClose)
  return (
    <div className="gen-wipe-up fixed inset-0 lg:left-[var(--side-w,220px)] z-50 bg-[#f3f5f9] overflow-y-auto">
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="max-w-2xl mx-auto px-4 py-2 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[17px] font-bold leading-tight text-slate-900 truncate">{title}</div>
            {subtitle && <div className="text-[13px] text-slate-500 font-medium truncate">{subtitle}</div>}
          </div>
          <CloseX onClick={onClose} />
        </div>
      </div>
      <div className="max-w-2xl mx-auto px-3 py-3 space-y-3 pb-28">{children}</div>
    </div>
  )
}
