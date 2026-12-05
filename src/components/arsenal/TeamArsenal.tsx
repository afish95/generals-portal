'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useStaffPitches } from './staffData'
import { arsenalStuff, maxOf, mean, pitchInfo, stuffColor, summarize, type RPitch } from '@/lib/rapsodo'

/** Stats → Training (coaches): every pitcher's Rapsodo arsenal in one table; tap for their Arsenal Report. */
export default function TeamArsenal({ full = false, who, onWho }: { /** Show every pitcher (no Show All) */ full?: boolean; /** Controlled by the page: the checkbox sets it for the whole page */ who?: 'roster' | 'all'; onWho?: (w: 'roster' | 'all') => void }) {
  const d = useStaffPitches()
  const rows = d?.rows ?? null
  const names = useMemo(() => d?.names ?? new Map<string, string>(), [d])
  const [open, setOpen] = useState(full)
  const [showAllOwn, setShowAll] = useState(false)
  const showAll = who ? who === 'all' : showAllOwn
  const pitchers = useMemo(() => {
    const by = new Map<string, RPitch[]>()
    ;(rows || []).forEach((p) => {
      const k = p.athlete_id ?? `name:${p.player_name.toLowerCase()}`
      by.set(k, [...(by.get(k) || []), p])
    })
    return [...by.entries()]
      .map(([k, l]) => {
        const sum = summarize(l)
        const fb = l.filter((p) => pitchInfo(p.pitch_type).fam === 'fb')
        const best = [...sum].filter((s) => s.stuff != null && s.n >= 5).sort((a, b) => (b.stuff ?? 0) - (a.stuff ?? 0))[0]
        const id = k.startsWith('name:') ? null : k
        return { id, name: id ? names.get(id) ?? l[0].player_name : l[0].player_name, n: l.length, last: l.map((p) => p.session_date).sort().pop() || '', fbMax: maxOf(fb.map((p) => p.velo)), fbAvg: mean(fb.map((p) => p.velo)), stuff: arsenalStuff(sum), best, types: sum }
      })
      .sort((a, b) => (a.id ? 0 : 1) - (b.id ? 0 : 1) || b.last.localeCompare(a.last))
  }, [rows, names])
  if (!rows) return <div className="h-24 rounded-3xl bg-white/60 animate-pulse" />
  const shown = showAll ? pitchers : pitchers.filter((p) => p.id)
  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-black text-slate-900">Pitching Arsenals <span className="text-[10px] font-bold text-slate-400">Stuff+ · FB Avg / Max</span></h2>
        <label className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
          <input type="checkbox" checked={showAll} onChange={(e) => (onWho ? onWho(e.target.checked ? 'all' : 'roster') : setShowAll(e.target.checked))} /> Include Graduates
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="text-xs text-slate-500">No Rapsodo data for current players yet. Import it in Coach Office → Players → Rapsodo.</p>
      ) : (
        <>
          <div className="divide-y divide-slate-100">
            {(open ? shown : shown.slice(0, 5)).map((p) => {
              const inner = (
                <div className="flex items-center gap-2.5 py-1.5">
                  <div className="w-8 h-8 rounded-full border-[3px] flex items-center justify-center text-[11px] font-black shrink-0" style={{ borderColor: stuffColor(p.stuff) }}>{p.stuff == null ? '–' : Math.round(p.stuff)}</div>
                  <div className="flex-1 min-w-0 text-sm font-extrabold text-slate-900 truncate">{p.name}{!p.id && <span className="ml-1.5 text-[10px] font-bold text-slate-400">not on roster</span>}</div>
                  <div className="text-[11px] text-slate-500 font-semibold whitespace-nowrap">
                    FB {p.fbAvg == null ? '–' : p.fbAvg.toFixed(1)} / {p.fbMax == null ? '–' : p.fbMax.toFixed(1)}
                    {p.best && <span className="ml-1.5 inline-block w-2 h-2 rounded-full align-middle" title={`Best: ${pitchInfo(p.best.type).label}`} style={{ background: pitchInfo(p.best.type).color }} />}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                </div>
              )
              return <Link key={p.id ?? p.name} href={`/arsenal?player=${encodeURIComponent(p.id ?? `name:${p.name}`)}`} className={`block ${p.id ? '' : 'opacity-80'}`}>{inner}</Link>
            })}
          </div>
          {!full && shown.length > 5 && (
            <button type="button" onClick={() => setOpen(!open)} className="w-full pt-1 text-[11px] font-extrabold text-[#1746b8] cursor-pointer">
              {open ? 'Show Less' : `Show All ${shown.length}`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
