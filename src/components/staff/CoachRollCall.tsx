'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { coachInvited, type ScheduleEvent } from '@/lib/schedule'

type Coach = { id: string; full_name: string }

/** For head coaches: which coaches said Present / Absent for an event, and who hasn't answered (coaches on that event's teams). */
export default function CoachRollCall({ e }: { e: ScheduleEvent }) {
  const [rows, setRows] = useState<{ coach: Coach; status: 'present' | 'absent' | null }[] | null>(null)
  useEffect(() => {
    const supabase = createClient()
    const kind = e.id < 0 ? 'workout' : 'event'
    const ref = Math.abs(e.id)
    ;(async () => {
      const [{ data: coaches }, { data: gm }, { data: gs }, { data: rv }] = await Promise.all([
        supabase.from('profiles').select('id, full_name, coach_access').eq('role', 'coach').eq('is_active', true).eq('has_login', true).order('full_name'),
        supabase.from('group_members').select('athlete_id, group_id'),
        supabase.from('team_groups').select('id, category'),
        supabase.from('coach_rsvps').select('user_id, status').eq('kind', kind).eq('ref_id', ref),
      ])
      const cat = new Map(((gs as { id: number; category: string }[]) || []).map((g) => [g.id, g.category]))
      const groupsOf = new Map<string, Set<number>>()
      ;((gm as { athlete_id: string; group_id: number }[]) || []).forEach((m) => groupsOf.set(m.athlete_id, (groupsOf.get(m.athlete_id) || new Set()).add(m.group_id)))
      const st = new Map(((rv as { user_id: string; status: 'present' | 'absent' }[]) || []).map((r) => [r.user_id, r.status]))
      // Same rule staff coaches see; head coaches show when they're on the event's groups or answered
      const attached = (c: Coach & { coach_access?: string }) =>
        st.has(c.id) || (c.coach_access === 'full' ? !e.group_ids?.length || e.group_ids.some((g) => groupsOf.get(c.id)?.has(g)) : coachInvited(e.group_ids, groupsOf.get(c.id) || new Set(), cat))
      setRows(((coaches as (Coach & { coach_access?: string })[]) || []).filter(attached).map((c) => ({ coach: c, status: st.get(c.id) || null })))
    })()
  }, [e.id, e.group_ids])
  if (!rows?.length) return null
  const short = (n: string) => n.replace(/^Coach\s+/i, '')
  const groups: [string, string, typeof rows][] = [
    ['Present', 'text-emerald-700', rows.filter((r) => r.status === 'present')],
    ['Absent', 'text-red-600', rows.filter((r) => r.status === 'absent')],
    ['No Reply', 'text-slate-400', rows.filter((r) => !r.status)],
  ]
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 space-y-0.5">
      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Coaches</div>
      {groups.map(([label, cls, list]) =>
        list.length ? (
          <div key={label} className="text-[11px] font-bold text-slate-600">
            <span className={`font-extrabold ${cls}`}>
              {label} {list.length}:
            </span>{' '}
            {list.map((r) => short(r.coach.full_name)).join(', ')}
          </div>
        ) : null
      )}
    </div>
  )
}
