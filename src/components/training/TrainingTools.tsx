'use client'

import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { BullpenReportSheet, JumpTest, MechanicsCheck, MechViewer, MovementScreen, MovementViewer } from '@/components/parts'
import { fmtScore, scoreColor } from '@/lib/bullpen'
import { createClient } from '@/lib/supabase'
import { prettyDate, timeAgo } from '@/lib/training'
import { MECH_SINCE, type MechResult } from '@/lib/mechanics'
import { focusOf } from '@/lib/mechPlan'
import { gameInfo, type GameKey, type GameResult } from '@/lib/bullpenGames'
import MechCard from './MechCard'
import JumpCard from '@/components/jump/JumpCard'
import MovementCard from '@/components/movement/MovementCard'
import { useLastScreen } from '@/components/movement/useLastScreen'
import ToolSections from './ToolTile'

type Script = { id: number; title: string; game: GameKey | null }
type Session = { id: number; session_date: string; avg_miss: number | null; bullpen_score: number | null; script_id: number | null; session_title: string | null; total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null; created_at: string; game: GameResult | null }

export default function TrainingTools({ athleteId, refreshKey = 0, onStart }: { athleteId: string; refreshKey?: number; onStart: (scriptId: number, title: string) => void}) {
  const [scripts, setScripts] = useState<Script[] | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [shown, setShown] = useState(5)
  const [report, setReport] = useState<number | null>(null)
  const [mech, setMech] = useState<'new' | 'view' | null>(null)
  const [lastMech, setLastMech] = useState<{ id: number; created_at: string; bucket: string | null; ceiling_mph: number | null } | null>(null)
  const [who, setWho] = useState('')
  const [mechKey, setMechKey] = useState(0)
  const [move, setMove] = useState<'new' | 'view' | null>(null)
  const [moveKey, setMoveKey] = useState(0)
  const [jump, setJump] = useState(false)
  const movement = useLastScreen(athleteId, moveKey)

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    Promise.all([
      supabase.from('bullpen_scripts').select('id, title, game').eq('is_active', true).order('sort_order'),
      supabase.from('bullpen_sessions').select('id, session_date, avg_miss, bullpen_score, script_id, session_title, total_pitches, strikes_count, intended_hits_count, batters_faced, aheads_count, created_at, game').eq('player_id', athleteId).order('created_at', { ascending: false }).limit(500),
    ]).then(([s, b]) => {
      if (cancelled) return
      setScripts((s.data as Script[]) || [])
      setSessions((b.data as Session[]) || [])
    })
    return () => {
      cancelled = true
    }
  }, [athleteId, refreshKey])

  useEffect(() => {
    const supabase = createClient()
    let off = false
    Promise.all([
      supabase.from('mechanics_checks').select('id, created_at, metrics, extras').eq('athlete_id', athleteId).gte('created_at', MECH_SINCE).order('created_at', { ascending: false }).limit(1),
      supabase.from('profiles').select('full_name').eq('id', athleteId).maybeSingle(),
    ]).then(([m, p]) => {
      if (off) return
      const c = ((m.data as unknown as (Pick<MechResult, 'metrics' | 'extras'> & { id: number; created_at: string })[]) || [])[0]
      const f = c && focusOf({ metrics: c.metrics || {}, extras: c.extras || {} } as MechResult)
      setLastMech(c && f ? { id: c.id, created_at: c.created_at, bucket: f.bucket, ceiling_mph: f.mph } : null)
      setWho((p.data as { full_name: string } | null)?.full_name || '')
    })
    return () => {
      off = true
    }
  }, [athleteId, refreshKey, mechKey])

  if (!scripts) return <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />

  const tile = (t: Script) => {
    const mine = sessions.filter((s) => s.script_id === t.id && (!t.game || s.game))
    if (!mine.length) return 'Not tried yet'
    if (t.game === 'horse' || t.game === 'tictactoe') {
      const w = mine.filter((s) => s.game!.won === true).length
      const l = mine.filter((s) => s.game!.won === false).length
      return `Record: ${w}–${l}`
    }
    const g = t.game ? gameInfo(t.game) : null
    const scores = g ? mine.filter((s) => s.game?.board).map((s) => Number(s.game!.value)) : mine.filter((s) => s.avg_miss != null && s.total_pitches >= 10).map((s) => Number(s.avg_miss))
    const best = scores.length ? (g ? g.show(g.better === 'low' ? Math.min(...scores) : Math.max(...scores)) : `${Math.min(...scores).toFixed(1)}″ avg miss`) : null
    return best ? `Best: ${best}` : `Last ${timeAgo(mine[0].created_at)}`
  }
  const title = (s: Session) => s.session_title || scripts.find((t) => t.id === s.script_id)?.title || 'Bullpen'

  return (
    <section className="space-y-3">
      <MechCard
        line={
          lastMech
            ? (() => {
                const left = 21 - Math.floor((Date.now() - Date.parse(lastMech.created_at)) / 86400000)
                return `${lastMech.bucket ? `Focus ${lastMech.bucket}` : 'On track'} · ${left > 0 ? `Retest in ${left} day${left === 1 ? '' : 's'}` : 'Retest due now'}`
              })()
            : '3 pitches · 2 phones · ~10 min'
        }
        reports="Last Report"
        onStart={() => setMech('new')}
        onReports={lastMech ? () => setMech('view') : undefined}
      />
      <div className="grid grid-cols-2 gap-3">
      <MovementCard tile line={movement.line} reports="Report" onStart={() => setMove('new')} onReports={movement.any ? () => setMove('view') : undefined} />
      <JumpCard onStart={() => setJump(true)} />
      </div>
      <ToolSections tools={scripts} line={tile} onOpen={(t) => onStart(t.id, t.title)} />
      {sessions.length > 0 && (
        <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Recent Sessions</div>
          <ul className="divide-y divide-slate-100">
            {sessions.slice(0, shown).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setReport(s.id)} className="w-full flex items-center gap-3 py-2.5 text-left cursor-pointer">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 truncate">{title(s)}</div>
                    <div className="text-[11px] font-semibold text-slate-500 tabular-nums truncate">
                      {prettyDate(s.session_date)} · {s.game ? s.game.label : s.batters_faced ? `${Math.round((100 * (s.aheads_count ?? 0)) / s.batters_faced)}% ahead` : `${s.total_pitches ? Math.round((100 * s.strikes_count) / s.total_pitches) : 0}% strikes`}
                    </div>
                  </div>
                  {s.game ? <span className={`text-lg font-black tabular-nums ${s.game.won ? 'text-emerald-600' : 'text-slate-700'}`}>{s.game.big}</span> : s.bullpen_score != null && <span className={`text-lg font-black tabular-nums ${scoreColor(Number(s.bullpen_score))}`}>{fmtScore(Number(s.bullpen_score))}</span>}
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </button>
              </li>
            ))}
          </ul>
          {sessions.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + 10)} className="w-full mt-2 py-2 rounded-xl bg-slate-50 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              Show More
            </button>
          )}
        </section>
      )}
      {report != null && <BullpenReportSheet sessionId={report} onClose={() => setReport(null)} />}
      {mech === 'new' && <MechanicsCheck athleteId={athleteId} athleteName={who} onClose={() => setMech(null)} onSaved={() => setMechKey((k) => k + 1)} />}
      {jump && <JumpTest athleteId={athleteId} athleteName={who} onClose={() => setJump(false)} />}
      {move === 'new' && <MovementScreen athleteId={athleteId} athleteName={who} onClose={() => setMove(null)} onSaved={() => setMoveKey((k) => k + 1)} />}
      {move === 'view' && <MovementViewer athleteId={athleteId} athleteName={who} onClose={() => setMove(null)} />}
      {mech === 'view' && <MechViewer athleteId={athleteId} athleteName={who} onClose={() => setMech(null)} />}
    </section>
  )
}
