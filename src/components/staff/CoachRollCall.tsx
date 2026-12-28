'use client'

import { CloseX } from '@/components/ui'
import { useEffect, useState } from 'react'
import { Bell, Briefcase, Pencil } from 'lucide-react'
import { callApi } from '@/lib/api'
import { prettyDate } from '@/lib/training'
import { createClient } from '@/lib/supabase'
import { coachInvited, type ScheduleEvent } from '@/lib/schedule'
import { useProfile } from '@/components/shell/AppShell'
import RsvpEditList from '@/components/coach/RsvpEditList'

type Coach = { id: string; full_name: string }

/** For head coaches: which coaches said Present / Absent for an event, and who hasn't answered (coaches on that event's teams). */
export default function CoachRollCall({ e }: { e: ScheduleEvent }) {
  const [rows, setRows] = useState<{ coach: Coach; status: 'present' | 'absent' | null; by?: boolean }[] | null>(null)
  const [answering, setAnswering] = useState(false)
  const { isCoach, isStaff, viewAs, profile } = useProfile()
  const canEdit = isCoach && !isStaff && !viewAs.active
  const [roles, setRoles] = useState<Map<string, string>>(new Map())
  const [editing, setEditing] = useState(false)
  const [nudged, setNudged] = useState<string | null>(null)
  const kind = e.id < 0 ? 'workout' : 'event'
  const ref = Math.abs(e.id)
  useEffect(() => {
    const supabase = createClient()
    ;(async () => {
      const [{ data: coaches }, { data: gm }, { data: gs }, { data: rv }, { data: rl }] = await Promise.all([
        supabase.from('profiles').select('id, full_name, coach_access').eq('role', 'coach').eq('is_active', true).eq('has_login', true).order('full_name'),
        supabase.from('group_members').select('athlete_id, group_id'),
        supabase.from('team_groups').select('id, category'),
        supabase.from('coach_rsvps').select('user_id, status, set_by').eq('kind', kind).eq('ref_id', ref),
        supabase.from('event_staff_roles').select('coach_id, role').eq('kind', kind).eq('ref_id', ref),
      ])
      setRoles(new Map(((rl as { coach_id: string; role: string }[]) || []).map((r) => [r.coach_id, r.role])))
      const cat = new Map(((gs as { id: number; category: string }[]) || []).map((g) => [g.id, g.category]))
      const groupsOf = new Map<string, Set<number>>()
      ;((gm as { athlete_id: string; group_id: number }[]) || []).forEach((m) => groupsOf.set(m.athlete_id, (groupsOf.get(m.athlete_id) || new Set()).add(m.group_id)))
      const rvs = (rv as { user_id: string; status: 'present' | 'absent'; set_by: string | null }[]) || []
      const st = new Map(rvs.map((r) => [r.user_id, r.status]))
      const by = new Set(rvs.filter((r) => r.set_by).map((r) => r.user_id))
      // Same rule staff coaches see; head coaches show when they're on the event's groups or answered
      const attached = (c: Coach & { coach_access?: string }) =>
        st.has(c.id) || (c.coach_access === 'full' ? !e.group_ids?.length || e.group_ids.some((g) => groupsOf.get(c.id)?.has(g)) : coachInvited(e.group_ids, groupsOf.get(c.id) || new Set(), cat))
      setRows(((coaches as (Coach & { coach_access?: string })[]) || []).filter(attached).map((c) => ({ coach: c, status: st.get(c.id) || null, by: by.has(c.id) })))
    })()
  }, [e.id, e.group_ids, kind, ref])
  if (!rows?.length) return null
  const saveRole = async (coachId: string, role: string) => {
    const supabase = createClient()
    const v = role.trim()
    if ((roles.get(coachId) || '') === v) return
    setRoles((m) => {
      const n = new Map(m)
      if (v) n.set(coachId, v)
      else n.delete(coachId)
      return n
    })
    if (v) await supabase.from('event_staff_roles').upsert({ kind, ref_id: ref, coach_id: coachId, role: v }, { onConflict: 'kind,ref_id,coach_id' })
    else await supabase.from('event_staff_roles').delete().eq('kind', kind).eq('ref_id', ref).eq('coach_id', coachId)
  }
  const noReply = rows.filter((r) => !r.status).map((r) => r.coach.id)
  const nudge = async () => {
    const res = await callApi<{ recipients: number }>('/api/coach-nudge', { body: { coach_ids: noReply, kind, ref_id: ref, day: e.event_date, title: e.title, date: prettyDate(e.event_date, { weekday: 'short', month: 'short', day: 'numeric' }) } })
    setNudged(res.ok ? `Reminded ${noReply.length}` : 'Couldn’t send')
  }
  const short = (n: string) => n.replace(/^Coach\s+/i, '')
  const groups: [string, string, typeof rows][] = [
    ['Present', 'text-emerald-700', rows.filter((r) => r.status === 'present')],
    ['Absent', 'text-red-600', rows.filter((r) => r.status === 'absent')],
    ['No Reply', 'text-slate-400', rows.filter((r) => !r.status)],
  ]
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2 space-y-0.5">
      <div className="flex items-center gap-2">
        <div className="flex-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Coaches</div>
        {noReply.length > 0 && e.event_date >= new Date().toISOString().slice(0, 10) && (
          <button type="button" onClick={nudge} disabled={!!nudged} className="text-[10px] font-extrabold text-[#1746b8] flex items-center gap-0.5 cursor-pointer disabled:text-slate-400">
            <Bell className="w-3 h-3" /> {nudged || 'Nudge'}
          </button>
        )}
        {canEdit && (
          answering ? (
            <CloseX onClick={() => setAnswering(false)} className="!w-7 !h-7" />
          ) : (
            <button type="button" onClick={() => setAnswering(true)} className="gen-hit text-[10px] font-extrabold text-[#1746b8] flex items-center gap-0.5 cursor-pointer">
              <Pencil className="w-3 h-3" /> Edit
            </button>
          )
        )}
        {editing ? (
          <CloseX onClick={() => setEditing(false)} className="!w-7 !h-7" />
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="text-[10px] font-extrabold text-[#1746b8] flex items-center gap-0.5 cursor-pointer">
            <Briefcase className="w-3 h-3" /> Roles
          </button>
        )}
      </div>
      {editing && (
        <div className="space-y-1 py-1">
          {rows.map((r) => (
            <label key={r.coach.id} className="flex items-center gap-2">
              <span className="w-20 shrink-0 text-[11px] font-bold text-slate-600 truncate">{short(r.coach.full_name)}</span>
              <input defaultValue={roles.get(r.coach.id) || ''} onBlur={(ev) => saveRole(r.coach.id, ev.target.value)} placeholder="e.g. 1st Base Coach" className="flex-1 h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold" />
            </label>
          ))}
        </div>
      )}
      {answering && (
        <RsvpEditList
          kind={kind}
          refId={ref}
          labels={['Present', 'Absent']}
          people={rows.map((r) => ({ id: r.coach.id, name: short(r.coach.full_name), status: r.status, by: r.by }))}
          onChange={(id, status) => setRows((cur) => (cur ? cur.map((r) => (r.coach.id === id ? { ...r, status, by: !!status && id !== profile.id } : r)) : cur))}
        />
      )}
      {groups.map(([label, cls, list]) =>
        list.length ? (
          <div key={label} className="text-[11px] font-bold text-slate-600">
            <span className={`font-extrabold ${cls}`}>
              {label} {list.length}:
            </span>{' '}
            {list.map((r) => short(r.coach.full_name) + (roles.get(r.coach.id) ? ` (${roles.get(r.coach.id)})` : '')).join(', ')}
          </div>
        ) : null
      )}
    </div>
  )
}
