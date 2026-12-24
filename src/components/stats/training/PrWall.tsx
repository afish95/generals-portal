'use client'

import { PlayerName } from '@/components/player/PlayerCardHost'
import { useMemo, useState } from 'react'
import { Award } from 'lucide-react'
import { findPrs, fmtMark, metricDef, TREND_METRICS, useMarks } from './marks'
import { useCohorts } from './useCohorts'

const RANGES = [
  { key: 7, label: '7 Days' },
  { key: 30, label: '30 Days' },
  { key: 90, label: '90 Days' },
  { key: 365, label: '12 Months' },
  { key: 0, label: 'All-Time' },
] as const
const chip = (on: boolean) => `shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${on ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`
const prettyDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' })

/** Stats → Training → PR Wall: every new personal best, newest first */
export default function PrWall() {
  const marks = useMarks()
  const { active, filter, players } = useCohorts()
  const [days, setDays] = useState<number>(30)
  const [metric, setMetric] = useState('all')
  // current players only: alumni are never on a team list (Coach, Dec 24)
  const prs = useMemo(() => {
    const now = new Set(players.map((p) => p.id))
    return marks ? findPrs(marks).filter((p) => now.has(p.athlete_id)) : []
  }, [marks, players])
  const since = days ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) : ''
  const shown = prs.filter((p) => (!since || p.day >= since) && (metric === 'all' || p.metric === metric) && (!active.ids || active.ids.has(p.athlete_id)))
  const stats = TREND_METRICS.filter((m) => prs.some((p) => p.metric === m.key))
  if (!marks) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  const people = new Set(shown.map((p) => p.athlete_id)).size
  return (
    <div className="space-y-3">
      {filter}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {RANGES.map((r) => (
            <button key={r.key} type="button" onClick={() => setDays(r.key)} className={chip(days === r.key)}>{r.label}</button>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          <button type="button" onClick={() => setMetric('all')} className={chip(metric === 'all')}>All Stats</button>
          {stats.map((m) => (
            <button key={m.key} type="button" onClick={() => setMetric(m.key)} className={chip(metric === m.key)}>{m.short}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-center pt-1">
          <div className="rounded-xl bg-amber-50 py-2"><div className="text-xl font-black text-amber-700">{shown.length}</div><div className="text-[10px] font-bold text-amber-700/80">PRs</div></div>
          <div className="rounded-xl bg-slate-50 py-2"><div className="text-xl font-black text-slate-900">{people}</div><div className="text-[10px] font-bold text-slate-500">Players</div></div>
        </div>
        {shown.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">No PRs in this range yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.slice(0, 150).map((p, i) => {
              const m = metricDef(p.metric)
              const gain = Math.abs(p.value - p.prev)
              return (
                <li key={`${p.athlete_id}-${p.metric}-${p.day}-${i}`} className="py-2 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0"><Award className="w-4 h-4" /></div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 truncate"><PlayerName id={p.athlete_id} name={p.full_name} /></div>
                    <div className="text-[11px] font-semibold text-slate-500">{m.label} · {prettyDay(p.day)}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-slate-900 tabular-nums">{fmtMark(m, p.value)}</div>
                    <div className="text-[10px] font-black text-emerald-600 tabular-nums">▲ {m.lower ? '−' : '+'}{gain.toFixed(m.dp ?? 1)} vs {fmtMark(m, p.prev)}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <p className="text-[10px] font-semibold text-slate-400">A PR beats that player’s earlier best for the stat (a first-ever mark isn’t counted). Mound Velo includes bullpen velo.</p>
      </section>
    </div>
  )
}
