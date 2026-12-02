'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import type { ScheduleEvent } from '@/lib/schedule'

type Coach = { id: string; full_name: string }

/** For head coaches: which coaches said Present / Absent for an event, and who hasn't answered (coaches on that event's teams). */
export default function CoachRollCall({ e }: { e: ScheduleEvent }) {
  const [rows, setRows] = useState<{ coach: Coach; status: 'present' | 'absent' | null }[] | null>(null)
  useEffect(() => {
    const supabase = createClient()
    const kind = e.id < 0 ? 'workout' : 'event'
    const ref = Math.abs(e.id)
    ;(async () => {
      const [{ data: coaches }, { data: gm }, { data: rv }] = await Promise.all([
        supabase.from('profiles').select('id, full_name').eq('role', 'coach').eq('is_active', true).eq('has_login', true).order('full_name'),
        e.group_ids?.length ? supabase.from('group_members').select('athlete_id').in('group_id', e.group_ids) : Promise.resolve({ data: null }),
        supabase.from('coach_rsvps').select('user_id, status').eq('kind', kind).eq('ref_id', ref),
      ])
      const invited = gm ? new Set((gm as { athlete_id: string }[]).map((g) => g.athlete_id)) : null
      const st = new Map(((rv as { user_id: string; status: 'present' | 'absent' }[]) || []).map((r) => [r.user_id, r.status]))
      setRows(((coaches as Coach[]) || []).filter((c) => !invited || invited.has(c.id)).map((c) => ({ coach: c, status: st.get(c.id) || null })))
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
