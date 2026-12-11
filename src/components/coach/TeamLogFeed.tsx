'use client'

import { useEffect, useMemo, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { localDate, round1, timeAgo } from '@/lib/training'
import { CUP_CLASSES } from '@/lib/points'
import { PlayerName } from '@/components/player/PlayerCardHost'
import BullpenReportSheet from '@/components/bullpen/BullpenReportSheet'

type Ex = { id: number; name: string; tracking: string; unit: string | null }
type Log = { id: number; athlete_id: string; exercise_id: number; value: number | null; reps: number | null; weight: number | null; attempts: number | null; logged_at: string }
type Pen = { id: number; player_id: string; session_title: string | null; session_date: string; created_at: string; total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null }
type Row = { key: string; athlete: string; title: string; line: string; at: string; pr: boolean; pen?: number }

const pct = (n: number, d: number | null | undefined) => (d ? Math.round((100 * n) / d) : 0)
const STEP = 12

/** Coach Home: the team's latest logs (training stats, drills, bullpens), newest first, with class filters. */
export default function TeamLogFeed() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [people, setPeople] = useState<Map<string, { name: string; grad: number | null }>>(new Map())
  const [cls, setCls] = useState<number | 'all'>('all')
  const [n, setN] = useState(STEP)
  const [report, setReport] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    const sb = createClient()
    const since = new Date(Date.now() - 21 * 864e5).toISOString()
    ;(async () => {
      const [l, b, p, prs] = await Promise.all([
        sb.from('set_logs').select('id, athlete_id, exercise_id, value, reps, weight, attempts, logged_at').gte('logged_at', since).lte('logged_at', new Date(Date.now() + 864e5).toISOString()).order('logged_at', { ascending: false }).limit(600),
        sb.from('bullpen_sessions').select('id, player_id, session_title, session_date, created_at, total_pitches, strikes_count, intended_hits_count, batters_faced, aheads_count').gte('created_at', since).order('created_at', { ascending: false }).limit(100),
        sb.from('profiles').select('id, full_name, grad_year').eq('role', 'player'),
        sb.from('pr_events').select('set_log_id').gte('achieved_at', since),
      ])
      const logs = (l.data as Log[]) || []
      const exIds = [...new Set(logs.map((x) => x.exercise_id))]
      const { data: ex } = exIds.length ? await sb.from('exercises').select('id, name, tracking, unit').in('id', exIds) : { data: [] }
      if (cancelled) return
      const exMap = new Map(((ex as Ex[]) || []).map((e) => [e.id, e]))
      const prIds = new Set(((prs.data as { set_log_id: number | null }[]) || []).map((x) => x.set_log_id))
      const out: Row[] = []
      // One row per player per drill per day: best mark + set count
      const groups = new Map<string, Log[]>()
      for (const x of logs) {
        const k = `${x.athlete_id}|${localDate(new Date(x.logged_at))}|${x.exercise_id}`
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
        const line = [best != null ? `${round1(best)}${unit}` : reps ? `${reps} reps` : 'Done', g.length > 1 ? `${g.length} sets` : null].filter(Boolean).join(' · ')
        const at = g.map((x) => x.logged_at).sort().pop()!
        out.push({ key: `l${k}`, athlete: g[0].athlete_id, title: e.name, line, at, pr: g.some((x) => prIds.has(x.id)) })
      }
      for (const s of (b.data as Pen[]) || []) {
        const line = s.batters_faced ? `${s.total_pitches}P · ${pct(s.aheads_count ?? 0, s.batters_faced)}% Ahead` : `${s.total_pitches}P · ${pct(s.strikes_count, s.total_pitches)}% K · ${pct(s.intended_hits_count, s.total_pitches)}% Zone`
        out.push({ key: `b${s.id}`, athlete: s.player_id, title: s.session_title || 'Bullpen', line, at: s.created_at, pr: false, pen: s.id })
      }
      out.sort((a, c) => c.at.localeCompare(a.at))
      setPeople(new Map(((p.data as { id: string; full_name: string; grad_year: number | null }[]) || []).map((x) => [x.id, { name: x.full_name, grad: x.grad_year }])))
      setRows(out)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const shown = useMemo(() => (rows || []).filter((r) => people.has(r.athlete) && (cls === 'all' || people.get(r.athlete)?.grad === cls)), [rows, people, cls])

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-2.5">
      <div className="flex items-center gap-2">
        <ClipboardList className="w-4 h-4 text-[#1746b8]" />
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex-1">Recent Logs</span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        {(['all', ...CUP_CLASSES] as const).map((c) => (
          <button key={c} type="button" onClick={() => (setCls(c), setN(STEP))} className={`shrink-0 min-h-8 px-3 rounded-full border text-[11px] font-extrabold cursor-pointer ${cls === c ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
            {c === 'all' ? 'All' : `’${String(c).slice(2)}`}
          </button>
        ))}
      </div>
      {rows === null ? (
        <div className="h-24 rounded-2xl bg-slate-50 animate-pulse" />
      ) : shown.length === 0 ? (
        <p className="text-xs font-semibold text-slate-400">No logs in the last 3 weeks{cls !== 'all' ? ` for the Class of ${cls}` : ''}</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {shown.slice(0, n).map((r) => {
              const who = people.get(r.athlete)!
              return (
                <li key={r.key}>
                  <div
                    role={r.pen ? 'button' : undefined}
                    onClick={r.pen ? () => setReport(r.pen!) : undefined}
                    className={`py-2 flex items-center gap-3 ${r.pen ? 'cursor-pointer' : ''}`}
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-50 text-[#1746b8] text-[11px] font-extrabold flex items-center justify-center shrink-0">
                      {who.name.split(' ').map((s) => s[0]).join('').slice(0, 2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate" onClick={(e) => e.stopPropagation()}>
                        <PlayerName id={r.athlete} name={who.name} /> <span className="font-semibold text-slate-500">· {r.title}</span>
                      </div>
                      <div className="text-xs font-semibold text-slate-500 truncate">
                        {r.line}
                        {r.pr && <span className="ml-1.5 text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-white align-middle">PR</span>}
                        {r.pen && <span className="ml-1.5 text-[#1746b8] font-extrabold">Report ›</span>}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-slate-400 shrink-0">{timeAgo(r.at)}</span>
                  </div>
                </li>
              )
            })}
          </ul>
          {shown.length > n && (
            <button type="button" onClick={() => setN((x) => x + STEP)} className="w-full min-h-9 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              Show More
            </button>
          )}
        </>
      )}
      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
    </section>
  )
}
