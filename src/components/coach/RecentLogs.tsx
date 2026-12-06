'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, ClipboardList } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import BullpenReportSheet from '@/components/bullpen/BullpenReportSheet'
import { localDate, prettyDate, round1 } from '@/lib/training'

type Ex = { id: number; name: string; tracking: string; unit: string | null; is_demo: boolean | null }
type Log = { id: number; exercise_id: number; value: number | null; reps: number | null; weight: number | null; attempts: number | null; completed: boolean | null; logged_at: string }
type Pen = { id: number; session_title: string | null; session_date: string; total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null; bullpen_score: number | null }
type Rap = { session_date: string; velo: number | null; pitch_type: string | null }
type Row = { key: string; day: string; title: string; line: string; pr?: boolean; href?: string; pen?: number; sort: number }

const STEP = 6
const pct = (n: number, d: number | null | undefined) => (d ? Math.round((100 * n) / d) : 0)
const dayOf = (iso: string) => localDate(new Date(iso))

/** Coach athlete card: every recent log (latest ~400 sets, 60 bullpens, Rapsodo pens), newest first, grouped by day. Stats, drills, bullpens (open the report) and Rapsodo pens (open the Arsenal Report). */
export default function RecentLogs({ athleteId }: { athleteId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [n, setN] = useState(STEP)
  const [report, setReport] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    const sb = createClient()
    ;(async () => {
      const [l, b, r, p] = await Promise.all([
        sb.from('set_logs').select('id, exercise_id, value, reps, weight, attempts, completed, logged_at').eq('athlete_id', athleteId).order('logged_at', { ascending: false }).limit(400),
        sb.from('bullpen_sessions').select('id, session_title, session_date, total_pitches, strikes_count, intended_hits_count, batters_faced, aheads_count, bullpen_score').eq('player_id', athleteId).order('created_at', { ascending: false }).limit(60),
        sb.from('rapsodo_pitches').select('session_date, velo, pitch_type').eq('athlete_id', athleteId).order('pitched_at', { ascending: false }).limit(1500),
        sb.from('pr_events').select('set_log_id').eq('athlete_id', athleteId),
      ])
      const logs = (l.data as Log[]) || []
      const exIds = [...new Set(logs.map((x) => x.exercise_id))]
      const { data: ex } = exIds.length ? await sb.from('exercises').select('id, name, tracking, unit, is_demo').in('id', exIds) : { data: [] }
      if (cancelled) return
      const exMap = new Map(((ex as Ex[]) || []).map((e) => [e.id, e]))
      const prIds = new Set(((p.data as { set_log_id: number | null }[]) || []).map((x) => x.set_log_id))
      const out: Row[] = []

      // Training logs: one row per drill per day (best mark + set count)
      const groups = new Map<string, Log[]>()
      for (const x of logs) {
        const k = `${dayOf(x.logged_at)}:${x.exercise_id}`
        ;(groups.get(k) || groups.set(k, []).get(k)!).push(x)
      }
      for (const [k, g] of groups) {
        const e = exMap.get(g[0].exercise_id)
        if (!e) continue
        const lower = e.tracking === 'time'
        const val = (x: Log) => (e.tracking === 'accuracy' ? (x.attempts ? (100 * Number(x.value ?? 0)) / x.attempts : null) : e.tracking === 'weight' ? x.weight : x.value)
        const vals = g.map(val).filter((v): v is number => v != null)
        const best = vals.length ? (lower ? Math.min(...vals) : Math.max(...vals)) : null
        const unit = e.tracking === 'accuracy' ? '%' : e.tracking === 'weight' ? ' lb' : e.unit ? ` ${e.unit}` : ''
        const reps = g.reduce((s, x) => s + (x.reps ?? 0), 0)
        const parts = [
          best != null ? `${round1(best)}${unit}` : reps ? `${reps} reps` : 'Done',
          e.tracking === 'accuracy' && g.length === 1 && g[0].attempts ? `${round1(Number(g[0].value ?? 0))}/${g[0].attempts}` : null,
          g.length > 1 ? `${g.length} sets` : null,
        ].filter(Boolean)
        out.push({ key: `l${k}`, day: k.split(':')[0], title: e.name, line: parts.join(' · '), pr: g.some((x) => prIds.has(x.id)), sort: Math.max(...g.map((x) => new Date(x.logged_at).getTime())) })
      }

      for (const s of (b.data as Pen[]) || []) {
        const line = s.batters_faced
          ? `${s.total_pitches}P · ${pct(s.aheads_count ?? 0, s.batters_faced)}% Ahead`
          : `${s.total_pitches}P · ${pct(s.strikes_count, s.total_pitches)}% K · ${pct(s.intended_hits_count, s.total_pitches)}% Zone${s.bullpen_score != null ? ` · Score ${Number(s.bullpen_score) > 0 ? '+' : ''}${round1(Number(s.bullpen_score))}` : ''}`
        out.push({ key: `b${s.id}`, day: s.session_date, title: s.session_title || 'Bullpen', line, pen: s.id, sort: new Date(`${s.session_date}T23:00:00`).getTime() })
      }

      const raps = new Map<string, Rap[]>()
      for (const x of (r.data as Rap[]) || []) (raps.get(x.session_date) || raps.set(x.session_date, []).get(x.session_date)!).push(x)
      for (const [d, ps] of raps) {
        const v = ps.map((x) => Number(x.velo)).filter((x) => x > 0)
        const types = new Set(ps.map((x) => x.pitch_type).filter(Boolean)).size
        out.push({ key: `r${d}`, day: d, title: 'Rapsodo Bullpen', line: [`${ps.length}P`, v.length ? `Max ${round1(Math.max(...v))} mph` : null, types ? `${types} pitch type${types === 1 ? '' : 's'}` : null].filter(Boolean).join(' · '), href: `/arsenal?player=${athleteId}`, sort: new Date(`${d}T23:30:00`).getTime() })
      }

      out.sort((a, c) => (a.day === c.day ? c.sort - a.sort : a.day < c.day ? 1 : -1))
      setRows(out)
    })()
    return () => {
      cancelled = true
    }
  }, [athleteId])

  if (rows === null) return <div className="h-24 rounded-3xl bg-white/60 animate-pulse" />

  const days = [...new Set(rows.map((r) => r.day))]
  const shown = days.slice(0, n)

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs">
      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
      <div className="flex items-center gap-2 mb-2">
        <ClipboardList className="w-4 h-4 text-[#1746b8]" />
        <span className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Recent Logs</span>
        
      </div>
      {rows.length === 0 ? (
        <p className="text-xs font-medium text-slate-500">Nothing logged yet.</p>
      ) : (
        <div className="space-y-3">
          {shown.map((d) => (
            <div key={d}>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">{prettyDate(d, d.slice(0, 4) === localDate().slice(0, 4) ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })}</div>
              <ul className="divide-y divide-slate-100">
                {rows
                  .filter((r) => r.day === d)
                  .map((r) => {
                    const body = (
                      <>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">{r.title}</div>
                          <div className="text-xs font-semibold text-slate-500 truncate">{r.line}</div>
                        </div>
                        {r.pr && <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-amber-400 text-white text-[10px] font-black">PR</span>}
                        {(r.href || r.pen) && <ChevronRight className="w-4 h-4 shrink-0 text-slate-300" />}
                      </>
                    )
                    return (
                      <li key={r.key}>
                        {r.pen ? (
                          <button type="button" onClick={() => setReport(r.pen!)} className="w-full text-left py-2 flex items-center gap-2 cursor-pointer">{body}</button>
                        ) : r.href ? (
                          <Link href={r.href} className="py-2 flex items-center gap-2">{body}</Link>
                        ) : (
                          <div className="py-2 flex items-center gap-2">{body}</div>
                        )}
                      </li>
                    )
                  })}
              </ul>
            </div>
          ))}
          {days.length > STEP && (
            <button type="button" onClick={() => setN(n >= days.length ? STEP : n + 10)} className="w-full py-2 rounded-xl bg-slate-50 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              {n >= days.length ? 'Show Less' : 'Show More'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
