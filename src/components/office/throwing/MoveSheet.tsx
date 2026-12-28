'use client'

import { useState } from 'react'
import { SheetFrame } from '@/components/office/roster/shared'
import { NEEDS, type Series, type Suggestion } from '@/lib/throwingBoard'
import { DOT, type BoardData, type Person } from './ThrowingBoard'

/** Put one player in a drill group: the group, then (if it's an area) what he needs */
export default function MoveSheet({ d, p, tip, onPick, onClose }: { d: BoardData; p: Person; tip: Suggestion | null; onPick: (s: Series, why: string | null) => void; onClose: () => void }) {
  const at = d.placed.get(p.id)
  const start = tip ? d.series.find((s) => s.area === tip.area)?.id : at?.series_id
  const [sid, setSid] = useState<number | null>(start ?? null)
  const [why, setWhy] = useState<string | null>(tip?.why ?? at?.why ?? null)
  const s = d.series.find((x) => x.id === sid)
  const lines = s?.area ? NEEDS[s.area] : []
  return (
    <SheetFrame title={p.full_name} subtitle={tip ? [tip.why, tip.call].filter(Boolean).join('. ') : 'Drill Group'} onClose={onClose}>
      <ul className="space-y-2">
        {d.series.map((x) => {
          const on = x.id === sid
          const g = d.progs.get(x.progression_id)
          return (
            <li key={x.id} className={`rounded-2xl border-2 bg-white ${on ? 'border-[#1746b8]' : 'border-slate-200'}`}>
              <button type="button" aria-pressed={on} onClick={() => (setSid(x.id), setWhy(x.area && x.area === tip?.area ? tip.why : x.id === at?.series_id ? at.why : null))} className="w-full min-h-14 p-3 flex items-center gap-3 text-left cursor-pointer">
                <span aria-hidden className={`w-3 h-3 rounded-full shrink-0 ${DOT[x.area ?? ''] ?? 'bg-slate-400'}`} />
                <span className="flex-1 min-w-0">
                  <span className="block text-base font-black leading-tight">{g?.name}</span>
                  <span className="block text-[13px] font-semibold text-slate-600 leading-snug mt-0.5">{g?.drills.join(', ')}</span>
                </span>
                {tip?.area === x.area && <span className="shrink-0 text-xs font-extrabold text-emerald-700">Suggested</span>}
              </button>
              {on && lines.length > 0 && (
                <div className="px-3 pb-3 space-y-2">
                  <div className="text-[13px] font-extrabold text-slate-600">What He Needs</div>
                  <div className="flex flex-wrap gap-2">
                    {lines.map((l) => (
                      <button key={l} type="button" aria-pressed={why === l} onClick={() => setWhy(why === l ? null : l)} className={`min-h-11 px-3.5 rounded-2xl border text-[13px] font-extrabold text-left cursor-pointer ${why === l ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-300 text-slate-800'}`}>{l}</button>
                    ))}
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <button type="button" disabled={!s} onClick={() => s && onPick(s, s.area ? why : null)} className="w-full min-h-12 rounded-2xl bg-[#1746b8] text-white text-sm font-black cursor-pointer disabled:opacity-40">
        Save to {s ? d.progs.get(s.progression_id)?.name : 'a Group'}
      </button>
    </SheetFrame>
  )
}
