'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { MECH_SINCE } from '@/lib/mechanics'
import { STATUS_COLS, portlandToday, teamStatus, type MRow, type NeedKind } from '@/lib/mechStatus'

const NEED_STYLE: Record<NeedKind, string> = {
  due: 'bg-blue-100 text-[#1746b8]',
  quality: 'bg-slate-200 text-slate-700',
  drop: 'bg-red-100 text-red-800',
  strength: 'bg-violet-100 text-violet-800',
  stuck: 'bg-amber-100 text-amber-800',
  flag: 'bg-orange-100 text-orange-800',
}

/**
 * Coach view of the development engine: who needs you (retest due, real drop, C-quality, velo flat, stuck, new flag),
 * who's on track, who hasn't been checked.
 * Loads only the small columns (no skeletons) so it stays fast.
 */
export default function MechEngine({ pitchers, onOpen }: { pitchers: { id: string; full_name: string }[]; onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<MRow[] | null>(null)
  const [showOk, setShowOk] = useState(false)
  useEffect(() => {
    const since = new Date(Date.now() - 200 * 86400000).toISOString()
    createClient()
      .from('mechanics_checks')
      .select(STATUS_COLS)
      .gte('created_at', since)
      .gte('created_at', MECH_SINCE)
      .order('created_at')
      .limit(3000)
      .then(({ data }) => setRows((data as MRow[]) || []))
  }, [])
  const today = portlandToday()
  const status = useMemo(() => teamStatus(rows || [], today), [rows, today])
  const name = useMemo(() => new Map(pitchers.map((p) => [p.id, p.full_name])), [pitchers])
  if (!rows) return <div className="h-28 rounded-3xl bg-white/70 animate-pulse" />
  const mine = status.filter((s) => name.has(s.athleteId))
  const need = mine.filter((s) => s.needs.length).sort((a, b) => b.needs.length - a.needs.length || a.daysLeft - b.daysLeft)
  const ok = mine.filter((s) => !s.needs.length).sort((a, b) => a.daysLeft - b.daysLeft)
  const never = pitchers.filter((p) => !status.some((s) => s.athleteId === p.id))

  return (
    <div className="space-y-3">
      <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="flex items-baseline px-4 pt-3.5 pb-2">
          <h3 className="flex-1 text-[15px] font-black">Needs You</h3>
          <span className="text-xs font-extrabold text-slate-500">
            {need.length} · {ok.length} on track{never.length ? ` · ${never.length} not checked` : ''}
          </span>
        </div>
        {!need.length ? (
          <p className="px-4 pb-4 text-sm font-semibold text-slate-600">{mine.length ? 'Nothing needs you. Every checked pitcher is on track.' : 'No checks yet. Pick a player and tap Start.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {need.map((s) => (
              <li key={s.athleteId}>
                <button type="button" onClick={() => onOpen(s.athleteId)} className="w-full text-left px-4 py-3 cursor-pointer">
                  <div className="flex items-baseline gap-2">
                    <span className="flex-1 text-sm font-extrabold">{name.get(s.athleteId)}</span>
                    <span className="text-[11px] font-bold text-slate-500">{s.focus ? `Focus ${s.focus}` : 'On target'}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {s.needs.map((n) => (
                      <span key={n.kind} className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${NEED_STYLE[n.kind]}`}>
                        {n.text}
                      </span>
                    ))}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => setShowOk(!showOk)} aria-expanded={showOk} className="w-full flex items-center gap-2 px-4 py-3 border-t border-slate-100 text-left cursor-pointer">
          <span className="flex-1 text-[13px] font-extrabold text-emerald-700">On Track · {ok.length}</span>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showOk ? 'rotate-180' : ''}`} />
        </button>
        {showOk && (
          <ul className="px-4 pb-3 space-y-1.5">
            {ok.map((s) => (
              <li key={s.athleteId}>
                <button type="button" onClick={() => onOpen(s.athleteId)} className="w-full flex items-baseline gap-2 text-left cursor-pointer">
                  <span className="flex-1 text-[13px] font-bold">{name.get(s.athleteId)}</span>
                  <span className="text-[11px] font-semibold text-slate-500">Retest in {s.daysLeft} day{s.daysLeft === 1 ? '' : 's'}</span>
                </button>
              </li>
            ))}
            {never.length > 0 && <li className="pt-1 text-[11px] font-semibold text-slate-500">Not checked yet: {never.map((p) => p.full_name.split(' ')[0]).join(', ')}</li>}
          </ul>
        )}
      </section>
    </div>
  )
}
