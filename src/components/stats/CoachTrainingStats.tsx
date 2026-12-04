'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'
import PositionLeaderboard from '@/components/stats/PositionLeaderboard'
import TrainingPercentiles from '@/components/training/TrainingPercentiles'
import TeamArsenal from '@/components/arsenal/TeamArsenal'

type P = { id: string; full_name: string; position_group: string | null; grad_year: number | null }
type Cohort = { key: string; label: string; ids: Set<string> | null }

/** Stats → Training for coaches: training leaderboards and any player's training percentiles, filtered by team or class. */
export default function CoachTrainingStats({ myId }: { myId: string }) {
  const [players, setPlayers] = useState<P[]>([])
  const [teams, setTeams] = useState<{ id: number; name: string; ids: Set<string> }[]>([])
  const [by, setBy] = useState<'team' | 'class'>('team')
  const [cohort, setCohort] = useState('all')
  const [pick, setPick] = useState('')

  useEffect(() => {
    const supabase = createClient()
    Promise.all([
      supabase.from('profiles').select('id, full_name, position_group, grad_year').eq('role', 'player').eq('is_active', true).order('full_name'),
      supabase.from('team_groups').select('id, name, sort_order').eq('category', 'Team').order('sort_order'),
      supabase.from('group_members').select('group_id, athlete_id'),
    ]).then(([p, g, m]) => {
      setPlayers((p.data as P[]) || [])
      const mem = (m.data as { group_id: number; athlete_id: string }[]) || []
      setTeams(((g.data as { id: number; name: string }[]) || []).map((t) => ({ ...t, ids: new Set(mem.filter((x) => x.group_id === t.id).map((x) => x.athlete_id)) })))
    })
  }, [])

  const cohorts: Cohort[] = useMemo(() => {
    const all: Cohort = { key: 'all', label: 'All', ids: null }
    if (by === 'team') return [all, ...teams.filter((t) => t.ids.size).map((t) => ({ key: `t${t.id}`, label: t.name, ids: t.ids }))]
    const years = [...new Set(players.map((p) => p.grad_year).filter((y): y is number => !!y))].sort()
    return [all, ...years.map((y) => ({ key: `c${y}`, label: `Class of ${y}`, ids: new Set(players.filter((p) => p.grad_year === y).map((p) => p.id)) }))]
  }, [by, teams, players])
  const active = cohorts.find((c) => c.key === cohort) || cohorts[0]
  const shown = players.filter((p) => !active.ids || active.ids.has(p.id))
  const player = players.find((p) => p.id === pick)

  return (
    <div className="space-y-4">
      <TeamArsenal />
      <h2 className="pt-2 px-1 text-lg font-black text-slate-900">Training Leaderboards</h2>
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2.5">
        <div className="flex items-center gap-2">
          <span className="flex-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Filter</span>
          <div className="flex p-0.5 rounded-lg bg-slate-100">
            {(['team', 'class'] as const).map((b) => (
              <button key={b} type="button" onClick={() => (setBy(b), setCohort('all'))} className={`px-3 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${by === b ? 'bg-white shadow-sm text-[#1746b8]' : 'text-slate-500'}`}>
                {b === 'team' ? 'Teams' : 'Classes'}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {cohorts.map((c) => (
            <button key={c.key} type="button" onClick={() => setCohort(c.key)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${active.key === c.key ? 'bg-[#1746b8] text-white' : 'bg-slate-100 text-slate-600'}`}>
              {c.label}
              {c.ids && <span className={`ml-1 ${active.key === c.key ? 'text-blue-200' : 'text-slate-400'}`}>{c.ids.size}</span>}
            </button>
          ))}
        </div>
      </section>

      <PositionLeaderboard key={`lb-${active.key}`} myId={myId} onlyIds={active.ids} />

      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 shadow-xs space-y-2">
        <label htmlFor="tp-player" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Player Training Percentiles{active.ids ? ` · vs ${active.label}` : ''}
        </label>
        <select id="tp-player" value={pick} onChange={(e) => setPick(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-bold bg-white">
          <option value="">Choose a player…</option>
          {shown.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
            </option>
          ))}
        </select>
      </section>
      {player && <TrainingPercentiles key={`${player.id}-${active.key}`} myId={player.id} position={player.position_group} onlyIds={active.ids} />}
    </div>
  )
}
