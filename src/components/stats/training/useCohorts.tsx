'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase'

export type CPlayer = { id: string; full_name: string; position_group: string | null; grad_year: number | null }
export type Cohort = { key: string; label: string; ids: Set<string> | null }

let base: Promise<{ players: CPlayer[]; teams: { id: number; name: string; ids: Set<string> }[] }> | null = null
const loadBase = () =>
  (base ??= (async () => {
    const sb = createClient()
    const [p, g, m] = await Promise.all([
      sb.from('profiles').select('id, full_name, position_group, grad_year').eq('role', 'player').eq('is_active', true).eq('is_alumni', false).order('full_name'),
      sb.from('team_groups').select('id, name, sort_order').eq('category', 'Team').order('sort_order'),
      sb.from('group_members').select('group_id, athlete_id'),
    ])
    const mem = (m.data as { group_id: number; athlete_id: string }[]) || []
    return {
      players: (p.data as CPlayer[]) || [],
      teams: ((g.data as { id: number; name: string }[]) || []).map((t) => ({ ...t, ids: new Set(mem.filter((x) => x.group_id === t.id).map((x) => x.athlete_id)) })),
    }
  })())

/** Teams / Classes filter shared by the Training sections (All = everyone, graduates included where the data has them). */
export function useCohorts() {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadBase>> | null>(null)
  const [by, setBy] = useState<'team' | 'class'>('team')
  const [cohort, setCohort] = useState('all')
  useEffect(() => {
    let live = true
    loadBase().then((d) => live && setData(d))
    return () => {
      live = false
    }
  }, [])
  const players = useMemo(() => data?.players ?? [], [data])
  const cohorts: Cohort[] = useMemo(() => {
    const all: Cohort = { key: 'all', label: 'All', ids: null }
    if (!data) return [all]
    if (by === 'team') return [all, ...data.teams.filter((t) => t.ids.size).map((t) => ({ key: `t${t.id}`, label: t.name, ids: t.ids }))]
    const years = [...new Set(players.map((p) => p.grad_year).filter((y): y is number => !!y))].sort()
    return [all, ...years.map((y) => ({ key: `c${y}`, label: `Class of ${y}`, ids: new Set(players.filter((p) => p.grad_year === y).map((p) => p.id)) }))]
  }, [by, data, players])
  const active = cohorts.find((c) => c.key === cohort) || cohorts[0]
  const filter = (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-3 shadow-xs space-y-2">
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
  )
  return { players, active, filter }
}
