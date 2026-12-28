'use client'

import { useMemo, useState } from 'react'
import { better, fmtMark, TREND_METRICS, useMarks } from './marks'
import { useCohorts } from './useCohorts'

const chip = (on: boolean) => `shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${on ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`
const monthLabel = (m: string, withYear = false) => new Date(`${m}-15T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: withYear ? '2-digit' : undefined })
type Pt = { month: string; avg: number; top: number; n: number; best: number; bestName: string }

/** Stats → Training → Program Trends: team average and top-5 average of each player's monthly best */
export default function ProgramTrends() {
  const marks = useMarks()
  const { active, filter } = useCohorts()
  const [metric, setMetric] = useState('mound_velo')
  const [span, setSpan] = useState<'12' | '24' | 'all'>('all')
  const [pick, setPick] = useState<string | null>(null)
  const m = TREND_METRICS.find((x) => x.key === metric)!
  const stats = TREND_METRICS.filter((x) => marks?.some((r) => r.metric === x.key))

  const pts: Pt[] = useMemo(() => {
    if (!marks) return []
    const best = new Map<string, { v: number; name: string }>() // month|athlete
    marks.forEach((r) => {
      if (r.metric !== metric || (active.ids && !active.ids.has(r.athlete_id))) return
      const k = `${r.day.slice(0, 7)}|${r.athlete_id}`
      const b = best.get(k)
      if (!b || better(m, r.value, b.v)) best.set(k, { v: r.value, name: r.full_name })
    })
    const byMonth = new Map<string, { v: number; name: string }[]>()
    best.forEach((v, k) => {
      const mo = k.split('|')[0]
      byMonth.set(mo, [...(byMonth.get(mo) || []), v])
    })
    const cut = span === 'all' ? '' : new Date(new Date().setMonth(new Date().getMonth() - Number(span))).toISOString().slice(0, 7)
    return [...byMonth.entries()]
      .filter(([mo]) => !cut || mo >= cut)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, l]) => {
        const s = [...l].sort((a, b) => (m.lower ? a.v - b.v : b.v - a.v))
        const top = s.slice(0, 5)
        return { month, n: l.length, avg: l.reduce((a, b) => a + b.v, 0) / l.length, top: top.reduce((a, b) => a + b.v, 0) / top.length, best: s[0].v, bestName: s[0].name }
      })
  }, [marks, metric, m, active, span])

  if (!marks) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  const W = 340,
    H = 210,
    L = 34,
    R = 10,
    T = 12,
    B = 26
  const vals = pts.flatMap((p) => [p.avg, p.top])
  const lo = vals.length ? Math.min(...vals) : 0,
    hi = vals.length ? Math.max(...vals) : 1
  const pad = (hi - lo) * 0.12 || 1
  const y0 = lo - pad,
    y1 = hi + pad
  const X = (i: number) => (pts.length < 2 ? (L + W - R) / 2 : L + (i / (pts.length - 1)) * (W - L - R))
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B)
  const line = (k: 'avg' | 'top') => pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[k]).toFixed(1)}`).join(' ')
  const ticks = [y0 + pad, (y0 + y1) / 2, y1 - pad]
  const sel = pts.find((p) => p.month === pick) ?? pts[pts.length - 1]
  const first = pts[0],
    last = pts[pts.length - 1]
  const delta = first && last && pts.length > 1 ? last.avg - first.avg : null
  const every = Math.max(1, Math.ceil(pts.length / 6))

  return (
    <div className="space-y-3">
      {filter}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {stats.map((x) => (
            <button key={x.key} type="button" onClick={() => (setMetric(x.key), setPick(null))} className={chip(metric === x.key)}>{x.short}</button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          {(['12', '24', 'all'] as const).map((s) => (
            <button key={s} type="button" onClick={() => (setSpan(s), setPick(null))} className={chip(span === s)}>{s === 'all' ? 'All-Time' : `${s} Months`}</button>
          ))}
        </div>
        {pts.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">No {m.label} marks for this group yet.</p>
        ) : (
          <>
            <div className="flex items-end justify-between pt-1">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">{m.label} · {monthLabel(sel.month, true)}</div>
                <div className="text-2xl font-black text-slate-900 tabular-nums">{fmtMark(m, sel.avg)}</div>
                <div className="text-[11px] font-semibold text-slate-500">Team avg of {sel.n} player{sel.n === 1 ? '' : 's'} · Top 5 {fmtMark(m, sel.top)} · Best {sel.bestName.split(' ')[0]} {fmtMark(m, sel.best)}</div>
              </div>
              {delta != null && (
                <div className={`text-right text-[11px] font-black ${(m.lower ? delta < 0 : delta > 0) ? 'text-emerald-600' : 'text-red-500'}`}>
                  {(m.lower ? delta < 0 : delta > 0) ? '▲' : '▼'} {Math.abs(delta).toFixed(m.dp ?? 1)}
                  <div className="text-[10px] font-bold text-slate-400">since {monthLabel(first.month, true)}</div>
                </div>
              )}
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full lg:h-[420px]">
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke="#eef2f7" />
                  <text x={L - 4} y={Y(t) + 3} fontSize="9" fill="#94a3b8" textAnchor="end">{t.toFixed(m.dp === 2 ? 2 : m.dp === 0 ? 0 : 1)}</text>
                </g>
              ))}
              {pts.map((p, i) =>
                i % every === 0 || i === pts.length - 1 ? (
                  <text key={p.month} x={X(i)} y={H - 8} fontSize="9" fill="#94a3b8" textAnchor="middle">{monthLabel(p.month, i === 0 || p.month.endsWith('-01'))}</text>
                ) : null
              )}
              <path d={line('top')} fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />
              <path d={line('avg')} fill="none" stroke="#1746b8" strokeWidth="2.5" strokeLinejoin="round" />
              {pts.map((p, i) => (
                <g key={p.month} onClick={() => setPick(p.month)} className="cursor-pointer">
                  <rect x={X(i) - 10} y={T} width="20" height={H - T - B} fill="transparent" />
                  <circle cx={X(i)} cy={Y(p.top)} r="3" fill="#f59e0b" />
                  <circle cx={X(i)} cy={Y(p.avg)} r={p.month === sel.month ? 5.5 : 3.5} fill="#1746b8" stroke="#fff" strokeWidth="1.5" />
                </g>
              ))}
            </svg>
            <div className="flex gap-4 text-[11px] font-bold text-slate-500">
              <span className="flex items-center gap-1.5"><span className="w-4 h-0.5 bg-[#1746b8]" />Team Avg</span>
              <span className="flex items-center gap-1.5"><span className="w-4 h-0 border-t-2 border-dashed border-amber-500" />Top 5 Avg</span>
            </div>
            <p className="text-[10px] font-semibold text-slate-400">Each point uses every player’s best mark that month. Tap a month for details. The team average moves with who tested that month, so check the player count.</p>
          </>
        )}
      </section>
    </div>
  )
}
