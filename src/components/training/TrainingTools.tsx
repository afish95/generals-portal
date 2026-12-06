'use client'

import { useEffect, useState } from 'react'
import { CalendarPlus, ChevronDown, ChevronRight, Play, Target } from 'lucide-react'
import BullpenReportSheet from '@/components/bullpen/BullpenReportSheet'
import { fmtScore, scoreColor } from '@/lib/bullpen'
import { createClient } from '@/lib/supabase'
import { prettyDate, timeAgo } from '@/lib/training'

type Script = { id: number; title: string; category: string; pitch_count: number; description: string | null; ab_pitches: number | null }
type Session = { id: number; session_date: string; avg_miss: number | null; bullpen_score: number | null; script_id: number | null; total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null; created_at: string }

export default function TrainingTools({ athleteId, refreshKey = 0, onStart, onAssign, coach = false }: { athleteId: string; refreshKey?: number; onStart: (scriptId: number, title: string) => void; /** Coaches: schedule this tool for the player */ onAssign?: (scriptId: number, title: string) => void; coach?: boolean }) {
  const [scripts, setScripts] = useState<Script[] | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const [report, setReport] = useState<number | null>(null)

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    Promise.all([
      supabase.from('bullpen_scripts').select('id, title, category, pitch_count, description, ab_pitches').eq('is_active', true).order('sort_order'),
      supabase.from('bullpen_sessions').select('id, session_date, avg_miss, bullpen_score, script_id, total_pitches, strikes_count, intended_hits_count, batters_faced, aheads_count, created_at').eq('player_id', athleteId).order('created_at', { ascending: false }).limit(500),
    ]).then(([s, b]) => {
      if (cancelled) return
      setScripts((s.data as Script[]) || [])
      setSessions((b.data as Session[]) || [])
    })
    return () => {
      cancelled = true
    }
  }, [athleteId, refreshKey])

  if (!scripts) return <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Training Tools</div>
      <p className="text-xs text-slate-500 -mt-1">{coach ? 'Run one live for this player now, or schedule it for a day and it shows in their Day Plan.' : 'Start a bullpen game or command drill on your own. Your coach can also add these to your day plan.'}</p>
      <ul className="space-y-2.5">
        {scripts.map((t) => {
          const mine = sessions.filter((s) => s.script_id === t.id)
          const bestCommand = mine.reduce((m, s) => Math.max(m, s.total_pitches ? Math.round((100 * s.intended_hits_count) / s.total_pitches) : 0), 0)
          const bestAhead = mine.reduce((m, s) => Math.max(m, s.batters_faced ? Math.round((100 * (s.aheads_count ?? 0)) / s.batters_faced) : 0), 0)
          const bestStrike = mine.reduce((m, s) => Math.max(m, s.total_pitches ? Math.round((100 * s.strikes_count) / s.total_pitches) : 0), 0)
          return (
            <li key={t.id} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </span>
                <button type="button" onClick={() => setOpen(open === t.id ? null : t.id)} className="flex-1 min-w-0 text-left cursor-pointer">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">{t.category} · {t.pitch_count} pitches</div>
                  <div className="text-sm font-extrabold text-slate-900">{t.title}</div>
                  {t.description && <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{t.description}</p>}
                  <div className="text-[10px] font-bold text-slate-500 mt-1.5">
                    {mine.length
                      ? `${mine.length} session${mine.length === 1 ? '' : 's'} · best ${t.ab_pitches ? `${bestAhead}% ahead` : `${bestStrike}% strikes · ${bestCommand}% hit zone`} · last ${timeAgo(mine[0].created_at)}`
                      : 'Not tried yet'}
                    {mine.length > 0 && <ChevronDown className={`inline w-3.5 h-3.5 ml-1 -mt-0.5 text-slate-400 transition-transform ${open === t.id ? 'rotate-180' : ''}`} />}
                  </div>
                </button>
                <div className="shrink-0 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => onStart(t.id, t.title)}
                    className="px-3 py-2 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> {onAssign ? 'Start Live' : 'Start'}
                  </button>
                  {onAssign && (
                    <button type="button" onClick={() => onAssign(t.id, t.title)} className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer">
                      <CalendarPlus className="w-3.5 h-3.5" /> Schedule
                    </button>
                  )}
                </div>
              </div>
              {open === t.id && mine.length > 0 && (
                <div className="mt-2.5 rounded-xl bg-white border border-amber-100 px-3 py-1">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 pt-1.5">Recent Sessions</div>
                  <ul className="divide-y divide-slate-100">
                    {mine.slice(0, 10).map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => setReport(s.id)} className="w-full flex items-center gap-3 py-2 text-left cursor-pointer">
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-extrabold text-slate-900 truncate">{prettyDate(s.session_date)}</div>
                            <div className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              {s.total_pitches} pitches ·{' '}
                              {s.batters_faced
                                ? `${Math.round((100 * (s.aheads_count ?? 0)) / s.batters_faced)}% ahead`
                                : `${s.total_pitches ? Math.round((100 * s.strikes_count) / s.total_pitches) : 0}% strikes${s.avg_miss != null ? ` · ${Number(s.avg_miss).toFixed(1)}″ avg miss` : ''}`}
                            </div>
                          </div>
                          {s.bullpen_score != null && <span className={`text-lg font-black tabular-nums ${scoreColor(Number(s.bullpen_score))}`}>{fmtScore(Number(s.bullpen_score))}</span>}
                          <ChevronRight className="w-4 h-4 text-slate-300" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
    </section>
  )
}
