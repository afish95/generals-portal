'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, Clock, FileDown, MapPin, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { addDays, localDate, prettyDate } from '@/lib/training'
import { KIND_STYLE, kindOf, mapLink, mergeTeamLifts, minutesOf, timeRange, visibleTo, type LiftWorkout, type ScheduleEvent } from '@/lib/schedule'
import { normalizePlan } from '@/lib/practicePlan'
import PracticePlanView from '@/components/practice/PracticePlanView'

type Rsvp = 'present' | 'absent'
const keyOf = (e: ScheduleEvent) => (e.id < 0 ? { kind: 'workout' as const, ref: -e.id } : { kind: 'event' as const, ref: e.id })
const rk = (e: ScheduleEvent) => `${keyOf(e).kind}:${keyOf(e).ref}`
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'

/** Staff coaches: only the events and team lifts they're attached to (whole program or their teams), with Present / Absent. */
export function useStaffSchedule(days: number, pastDays = 0) {
  const { profile } = useProfile()
  const supabase = createClient()
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null)
  const [groupNames, setGroupNames] = useState<Map<number, string>>(new Map())
  const [rsvps, setRsvps] = useState<Map<string, Rsvp>>(new Map())
  const from = addDays(localDate(), -pastDays)
  const to = addDays(localDate(), days)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [{ data: gm }, { data: ev }, { data: wk }, { data: rv }, { data: gs }] = await Promise.all([
        supabase.from('group_members').select('group_id').eq('athlete_id', profile.id),
        supabase.from('team_schedule').select('*').gte('event_date', from).lte('event_date', to).order('event_date'),
        supabase.from('workouts').select('id, workout_date, group_id, program_kind, start_time, end_time, location, location_url, notes').eq('program_kind', 'lifting').gte('workout_date', from).lte('workout_date', to),
        supabase.from('coach_rsvps').select('kind, ref_id, status').eq('user_id', profile.id),
        supabase.from('team_groups').select('id, name'),
      ])
      if (cancelled) return
      const mine = new Set(((gm as { group_id: number }[]) || []).map((g) => g.group_id))
      const all = mergeTeamLifts((ev as ScheduleEvent[]) || [], (wk as LiftWorkout[]) || []).filter((e) => visibleTo(e, mine))
      all.sort((a, b) => a.event_date.localeCompare(b.event_date) || (minutesOf(a.start_time) ?? 9999) - (minutesOf(b.start_time) ?? 9999))
      setEvents(all)
      setRsvps(new Map(((rv as { kind: string; ref_id: number; status: Rsvp }[]) || []).map((r) => [`${r.kind}:${r.ref_id}`, r.status])))
      setGroupNames(new Map(((gs as { id: number; name: string }[]) || []).map((g) => [g.id, g.name])))
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, from, to])

  const setRsvp = async (e: ScheduleEvent, status: Rsvp) => {
    const k = keyOf(e)
    const prev = rsvps.get(rk(e))
    setRsvps((m) => new Map(m).set(rk(e), status))
    const { error } = await supabase.from('coach_rsvps').upsert({ user_id: profile.id, kind: k.kind, ref_id: k.ref, status, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kind,ref_id' })
    if (error)
      setRsvps((m) => {
        const n = new Map(m)
        if (prev) n.set(rk(e), prev)
        else n.delete(rk(e))
        return n
      })
  }
  return { events, groupNames, rsvps, setRsvp }
}

export function EventCard({ e, rsvp, onRsvp, groupNames, showDate = false }: { e: ScheduleEvent; rsvp?: Rsvp; onRsvp: (s: Rsvp) => void; groupNames: Map<number, string>; showDate?: boolean }) {
  const [open, setOpen] = useState(false)
  const kind = kindOf(e.event_type)
  const style = KIND_STYLE[kind]
  const plan = normalizePlan(e.plan)
  const map = mapLink(e)
  const who = e.group_ids?.length ? e.group_ids.map((g) => groupNames.get(g)).filter(Boolean).join(' · ') : 'Whole Program'
  const past = e.event_date < localDate()
  return (
    <div className={`${card} overflow-hidden ${e.is_cancelled ? 'opacity-60' : ''}`}>
      <div className={`h-1 ${style.bar}`} />
      <div className="p-4 space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className={`text-[10px] font-extrabold uppercase tracking-wider ${style.text}`}>
              {style.label}
              {showDate && <span className="text-slate-400"> · {prettyDate(e.event_date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>}
            </div>
            <div className="text-base font-black text-slate-900 leading-tight">
              {e.title}
              {e.is_cancelled && <span className="ml-1.5 text-xs font-extrabold text-red-600">Cancelled</span>}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-bold text-slate-500">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {e.start_time ? timeRange(e) : 'Time TBA'}
              </span>
              {e.location && (
                <span className="flex items-center gap-1 min-w-0">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  {map ? (
                    <a href={map} target="_blank" rel="noreferrer" className="text-[#1746b8] truncate">
                      {e.location}
                    </a>
                  ) : (
                    <span className="truncate">{e.location}</span>
                  )}
                </span>
              )}
            </div>
            <div className="text-[11px] font-semibold text-slate-400 mt-0.5">{who}</div>
          </div>
        </div>

        {(plan || e.notes || e.practice_plan) && (
          <div>
            <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-xs font-extrabold text-[#1746b8] cursor-pointer">
              {plan ? 'Practice Plan' : 'Details'} <ChevronDown className={`w-3.5 h-3.5 transition ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
              <div className="mt-2 space-y-2">
                {plan ? <PracticePlanView plan={plan} startTime={e.start_time ?? null} /> : e.practice_plan && <p className="text-xs text-slate-600 whitespace-pre-line">{e.practice_plan}</p>}
                {e.notes && <p className="text-xs text-slate-600 whitespace-pre-line">{e.notes}</p>}
                {plan && e.id > 0 && (
                  <a href={`/practice-print?event=${e.id}`} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-[11px] font-extrabold">
                    <FileDown className="w-3.5 h-3.5" /> Export 1-Page
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {!e.is_cancelled && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={past}
              onClick={() => onRsvp('present')}
              className={`h-10 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 border cursor-pointer disabled:cursor-default ${rsvp === 'present' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-200 text-slate-700'}`}
            >
              <Check className="w-4 h-4" /> Present
            </button>
            <button
              type="button"
              disabled={past}
              onClick={() => onRsvp('absent')}
              className={`h-10 rounded-xl text-sm font-extrabold flex items-center justify-center gap-1.5 border cursor-pointer disabled:cursor-default ${rsvp === 'absent' ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-slate-200 text-slate-700'}`}
            >
              <X className="w-4 h-4" /> Absent
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

const dayLabel = (d: string) => {
  const t = localDate()
  if (d === t) return 'Today'
  if (d === addDays(t, 1)) return 'Tomorrow'
  return prettyDate(d, { weekday: 'long', month: 'short', day: 'numeric' })
}

function DayGroups({ events, rsvps, setRsvp, groupNames }: { events: ScheduleEvent[]; rsvps: Map<string, Rsvp>; setRsvp: (e: ScheduleEvent, s: Rsvp) => void; groupNames: Map<number, string> }) {
  const days = useMemo(() => {
    const m = new Map<string, ScheduleEvent[]>()
    events.forEach((e) => m.set(e.event_date, [...(m.get(e.event_date) || []), e]))
    return [...m.entries()]
  }, [events])
  return (
    <div className="space-y-4">
      {days.map(([d, es]) => (
        <section key={d} className="space-y-2">
          <div className={`${h} px-1`}>{dayLabel(d)}</div>
          {es.map((e) => (
            <EventCard key={rk(e)} e={e} rsvp={rsvps.get(rk(e))} onRsvp={(s) => setRsvp(e, s)} groupNames={groupNames} />
          ))}
        </section>
      ))}
    </div>
  )
}

/** Staff coach Home: Next Up, Today, the next 7 days, and how many still need a response. */
export function StaffHome() {
  const { profile } = useProfile()
  const { events, groupNames, rsvps, setRsvp } = useStaffSchedule(7)
  const today = localDate()
  if (!events) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  const upcoming = events.filter((e) => !e.is_cancelled)
  const next = upcoming[0]
  const todays = events.filter((e) => e.event_date === today && e !== next)
  const week = events.filter((e) => e.event_date > today && e !== next)
  const open = upcoming.filter((e) => !rsvps.get(rk(e))).length
  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs font-bold text-slate-500">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Welcome back, {profile.full_name.split(' ').slice(-1)[0]}</h1>
      </div>
      {open > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm font-extrabold text-amber-800">
          {open} {open === 1 ? 'event needs' : 'events need'} your Present / Absent this week
        </div>
      )}
      {next ? (
        <section className="space-y-2">
          <div className={`${h} px-1`}>Next Up · {dayLabel(next.event_date)}</div>
          <EventCard e={next} rsvp={rsvps.get(rk(next))} onRsvp={(s) => setRsvp(next, s)} groupNames={groupNames} />
        </section>
      ) : (
        <div className={`${card} p-6 text-center text-sm font-semibold text-slate-500`}>Nothing on your schedule this week.</div>
      )}
      {todays.length > 0 && <DayGroups events={todays} rsvps={rsvps} setRsvp={setRsvp} groupNames={groupNames} />}
      {week.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-black text-slate-900 px-1 pt-2">This Week</div>
          <DayGroups events={week} rsvps={rsvps} setRsvp={setRsvp} groupNames={groupNames} />
        </div>
      )}
    </div>
  )
}

/** Staff coach Schedule tab: everything they're attached to for the next 90 days. */
export function StaffScheduleList() {
  const [showPast, setShowPast] = useState(false)
  const [filter, setFilter] = useState<'all' | 'open'>('all')
  const { events, groupNames, rsvps, setRsvp } = useStaffSchedule(90, showPast ? 30 : 0)
  if (!events) return <div className="h-64 rounded-3xl bg-white/60 animate-pulse" />
  const list = filter === 'open' ? events.filter((e) => !e.is_cancelled && !rsvps.get(rk(e)) && e.event_date >= localDate()) : events
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-2xl font-extrabold text-slate-900 tracking-tight">Schedule</h1>
        <div className="flex p-0.5 rounded-xl bg-white border border-slate-200">
          {(['all', 'open'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${filter === f ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
              {f === 'all' ? 'All' : 'Needs Response'}
            </button>
          ))}
        </div>
      </div>
      <button type="button" onClick={() => setShowPast((p) => !p)} className="text-xs font-extrabold text-[#1746b8] cursor-pointer">
        {showPast ? 'Hide Past' : 'Show Past 30 Days'}
      </button>
      {list.length ? (
        <DayGroups events={list} rsvps={rsvps} setRsvp={setRsvp} groupNames={groupNames} />
      ) : (
        <div className={`${card} p-6 text-center text-sm font-semibold text-slate-500`}>{filter === 'open' ? 'You’re all caught up.' : 'Nothing on your schedule.'}</div>
      )}
    </div>
  )
}
