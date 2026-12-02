'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Clock, FileDown, MapPin, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { addDays, localDate, prettyDate } from '@/lib/training'
import { KIND_STYLE, coachInvited, gameDayLine, kindOf, mapLink, mergeTeamLifts, minutesOf, timeRange, type LiftWorkout, type ScheduleEvent } from '@/lib/schedule'
import { normalizePlan } from '@/lib/practicePlan'
import PracticePlanView from '@/components/practice/PracticePlanView'
import PlayerAttendanceSheet from './PlayerAttendanceSheet'
import { Briefcase, ClipboardCheck, Shirt } from 'lucide-react'

type Rsvp = 'present' | 'absent'
const keyOf = (e: ScheduleEvent) => (e.id < 0 ? { kind: 'workout' as const, ref: -e.id } : { kind: 'event' as const, ref: e.id })
const rk = (e: ScheduleEvent) => `${keyOf(e).kind}:${keyOf(e).ref}`
const card = 'bg-white rounded-3xl border border-slate-200/90 shadow-xs'
const h = 'text-[11px] font-extrabold uppercase tracking-wider text-slate-400'

/** Staff coaches: only the events and team lifts they're attached to (whole program or their teams), with Present / Absent. */
export function useStaffSchedule(from: string, to: string) {
  const { profile } = useProfile()
  const supabase = createClient()
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null)
  const [groupNames, setGroupNames] = useState<Map<number, string>>(new Map())
  const [rsvps, setRsvps] = useState<Map<string, Rsvp>>(new Map())
  const [roles, setRoles] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const [{ data: gm }, { data: ev }, { data: wk }, { data: rv }, { data: gs }, { data: rl }] = await Promise.all([
        supabase.from('group_members').select('group_id').eq('athlete_id', profile.id),
        supabase.from('team_schedule').select('*').gte('event_date', from).lte('event_date', to).order('event_date'),
        supabase.from('workouts').select('id, workout_date, group_id, program_kind, start_time, end_time, location, location_url, notes').eq('program_kind', 'lifting').gte('workout_date', from).lte('workout_date', to),
        supabase.from('coach_rsvps').select('kind, ref_id, status').eq('user_id', profile.id),
        supabase.from('team_groups').select('id, name, category'),
        supabase.from('event_staff_roles').select('kind, ref_id, role').eq('coach_id', profile.id),
      ])
      if (cancelled) return
      const mine = new Set(((gm as { group_id: number }[]) || []).map((g) => g.group_id))
      const cat = new Map(((gs as { id: number; category: string }[]) || []).map((g) => [g.id, g.category]))
      const all = mergeTeamLifts((ev as ScheduleEvent[]) || [], (wk as LiftWorkout[]) || []).filter((e) => coachInvited(e.group_ids, mine, cat))
      all.sort((a, b) => a.event_date.localeCompare(b.event_date) || (minutesOf(a.start_time) ?? 9999) - (minutesOf(b.start_time) ?? 9999))
      setEvents(all)
      setRsvps(new Map(((rv as { kind: string; ref_id: number; status: Rsvp }[]) || []).map((r) => [`${r.kind}:${r.ref_id}`, r.status])))
      setRoles(new Map(((rl as { kind: string; ref_id: number; role: string }[]) || []).map((r) => [`${r.kind}:${r.ref_id}`, r.role])))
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
  return { events, groupNames, rsvps, setRsvp, roles }
}

export function EventCard({ e, rsvp, onRsvp, groupNames, role, showDate = false }: { e: ScheduleEvent; rsvp?: Rsvp; onRsvp: (s: Rsvp) => void; groupNames: Map<number, string>; role?: string; showDate?: boolean }) {
  const { profile } = useProfile()
  const [open, setOpen] = useState(false)
  const [taking, setTaking] = useState(false)
  // Practice-plan blocks whose "who" names this coach (e.g. "Kabza / Moore")
  const last = profile.full_name.replace(/^Coach\s+/i, '').split(' ').slice(-1)[0].toLowerCase()
  const kind = kindOf(e.event_type)
  const style = KIND_STYLE[kind]
  const plan = normalizePlan(e.plan)
  const map = mapLink(e)
  const who = e.group_ids?.length ? e.group_ids.map((g) => groupNames.get(g)).filter(Boolean).join(' · ') : 'Whole Program'
  const past = e.event_date < localDate()
  const myBlocks = plan ? plan.blocks.filter((b) => last.length > 1 && b.who.toLowerCase().includes(last)) : []
  const gd = gameDayLine(e)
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

        {role && (
          <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-sm font-extrabold text-[#1746b8]">
            <Briefcase className="w-4 h-4 shrink-0" /> Your Role: {role}
          </div>
        )}
        {gd && (
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
            <Shirt className="w-4 h-4 shrink-0 text-slate-400" /> {gd}
          </div>
        )}
        {myBlocks.length > 0 && (
          <div className="rounded-xl bg-amber-50 px-3 py-2">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">Your Blocks</div>
            {myBlocks.map((b, i) => (
              <div key={i} className="text-xs font-bold text-slate-800">
                {b.title} <span className="text-slate-500 font-semibold">· {b.minutes} min{b.details ? ` · ${b.details}` : ''}</span>
              </div>
            ))}
          </div>
        )}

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

        {kind === 'practice' && !e.is_cancelled && e.id > 0 && e.event_date <= localDate() && (
          <button type="button" onClick={() => setTaking(true)} className="w-full h-10 rounded-xl bg-slate-900 text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
            <ClipboardCheck className="w-4 h-4" /> Take Player Attendance
          </button>
        )}
        {taking && <PlayerAttendanceSheet e={e} onClose={() => setTaking(false)} />}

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

function DayGroups({ events, rsvps, setRsvp, groupNames, roles }: { events: ScheduleEvent[]; rsvps: Map<string, Rsvp>; setRsvp: (e: ScheduleEvent, s: Rsvp) => void; groupNames: Map<number, string>; roles: Map<string, string> }) {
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
            <EventCard key={rk(e)} e={e} rsvp={rsvps.get(rk(e))} onRsvp={(s) => setRsvp(e, s)} groupNames={groupNames} role={roles.get(rk(e))} />
          ))}
        </section>
      ))}
    </div>
  )
}

/** Staff coach Home: Next Up, Today, the next 7 days, and how many still need a response. */
export function StaffHome({ topSlot }: { topSlot?: React.ReactNode }) {
  const { profile } = useProfile()
  const { events, groupNames, rsvps, setRsvp, roles } = useStaffSchedule(localDate(), addDays(localDate(), 7))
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
      {topSlot}
      {open > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm font-extrabold text-amber-800">
          {open} {open === 1 ? 'event needs' : 'events need'} your Present / Absent this week
        </div>
      )}
      {next ? (
        <section className="space-y-2">
          <div className={`${h} px-1`}>Next Up · {dayLabel(next.event_date)}</div>
          <EventCard e={next} rsvp={rsvps.get(rk(next))} onRsvp={(s) => setRsvp(next, s)} groupNames={groupNames} role={roles.get(rk(next))} />
        </section>
      ) : (
        <div className={`${card} p-6 text-center text-sm font-semibold text-slate-500`}>Nothing on your schedule this week.</div>
      )}
      {todays.length > 0 && <DayGroups events={todays} rsvps={rsvps} setRsvp={setRsvp} groupNames={groupNames} roles={roles} />}
      {week.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-black text-slate-900 px-1 pt-2">This Week</div>
          <DayGroups events={week} rsvps={rsvps} setRsvp={setRsvp} groupNames={groupNames} roles={roles} />
        </div>
      )}
    </div>
  )
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const sunday = (s: string) => {
  const d = parse(s)
  d.setDate(d.getDate() - d.getDay())
  return ymd(d)
}

/** Staff coach Schedule tab: Month, Week or List of everything they're attached to, with Present / Absent. */
export function StaffScheduleList() {
  const today = localDate()
  const [view, setView] = useState<'month' | 'week' | 'list'>('month')
  const [cursor, setCursor] = useState(today) // any day in the month/week being shown
  const [day, setDay] = useState(today)
  const [filter, setFilter] = useState<'all' | 'open'>('all')

  const monthStart = ymd(new Date(parse(cursor).getFullYear(), parse(cursor).getMonth(), 1))
  const gridStart = sunday(monthStart)
  const weekStart = sunday(cursor)
  const [from, to] = view === 'month' ? [gridStart, addDays(gridStart, 41)] : view === 'week' ? [weekStart, addDays(weekStart, 6)] : [today, addDays(today, 90)]
  const { events, groupNames, rsvps, setRsvp, roles } = useStaffSchedule(from, to)

  const byDay = useMemo(() => {
    const m = new Map<string, ScheduleEvent[]>()
    ;(events || []).forEach((e) => m.set(e.event_date, [...(m.get(e.event_date) || []), e]))
    return m
  }, [events])

  const shift = (n: number) => {
    const d = parse(cursor)
    if (view === 'month') d.setMonth(d.getMonth() + n, 1)
    else d.setDate(d.getDate() + 7 * n)
    setCursor(ymd(d))
  }
  const title =
    view === 'month'
      ? parse(cursor).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : `${prettyDate(weekStart, { month: 'short', day: 'numeric' })} – ${prettyDate(addDays(weekStart, 6), { month: 'short', day: 'numeric' })}`

  const listEvents = (events || []).filter((e) => filter === 'all' || (!e.is_cancelled && !rsvps.get(rk(e)) && e.event_date >= today))

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-2xl font-extrabold text-slate-900 tracking-tight">Schedule</h1>
      </div>
      <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-white border border-slate-200 shadow-xs">
        {(['month', 'week', 'list'] as const).map((v) => (
          <button key={v} type="button" onClick={() => (setView(v), setCursor(day))} className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${view === v ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
            {v === 'month' ? 'Month' : v === 'week' ? 'Week' : 'List'}
          </button>
        ))}
      </div>

      {view !== 'list' && (
        <div className={`${card} p-3`}>
          <div className="flex items-center justify-between mb-2">
            <button type="button" onClick={() => shift(-1)} aria-label="Previous" className="w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center cursor-pointer">
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <button type="button" onClick={() => (setCursor(today), setDay(today))} className="text-sm font-black text-slate-900 cursor-pointer">
              {title}
            </button>
            <button type="button" onClick={() => shift(1)} aria-label="Next" className="w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center cursor-pointer">
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[10px] font-extrabold text-slate-400 mb-1">
            {WEEKDAYS.map((w, i) => (
              <span key={i}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {Array.from({ length: view === 'month' ? 42 : 7 }, (_, i) => addDays(view === 'month' ? gridStart : weekStart, i)).map((d) => {
              const es = byDay.get(d) || []
              const inMonth = view === 'week' || d.slice(0, 7) === monthStart.slice(0, 7)
              const sel = d === day
              const needs = es.some((e) => !e.is_cancelled && !rsvps.get(rk(e)) && d >= today)
              return (
                <button key={d} type="button" onClick={() => setDay(d)} className={`relative mx-auto w-10 ${view === 'week' ? 'h-14' : 'h-11'} rounded-xl flex flex-col items-center justify-center cursor-pointer ${sel ? 'bg-[#1746b8] text-white' : d === today ? 'bg-blue-50 text-[#1746b8]' : inMonth ? 'text-slate-900' : 'text-slate-300'}`}>
                  <span className="text-sm font-extrabold tabular-nums">{Number(d.slice(8))}</span>
                  <span className="flex gap-0.5 h-1.5 mt-0.5">
                    {es.slice(0, 3).map((e) => (
                      <span key={rk(e)} className={`w-1.5 h-1.5 rounded-full ${sel ? 'bg-white' : KIND_STYLE[kindOf(e.event_type)].dot}`} />
                    ))}
                  </span>
                  {needs && !sel && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500" />}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 justify-center mt-2 text-[10px] font-bold text-slate-500">
            {(['game', 'practice', 'lift', 'program'] as const).map((k) => (
              <span key={k} className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${KIND_STYLE[k].dot}`} />
                {KIND_STYLE[k].label}
              </span>
            ))}
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Needs Response
            </span>
          </div>
        </div>
      )}

      {!events ? (
        <div className="h-40 rounded-3xl bg-white/60 animate-pulse" />
      ) : view === 'month' ? (
        <section className="space-y-2">
          <div className={`${h} px-1`}>{dayLabel(day)}</div>
          {(byDay.get(day) || []).length ? (
            (byDay.get(day) || []).map((e) => <EventCard key={rk(e)} e={e} rsvp={rsvps.get(rk(e))} onRsvp={(s) => setRsvp(e, s)} groupNames={groupNames} role={roles.get(rk(e))} />)
          ) : (
            <div className={`${card} p-5 text-center text-sm font-semibold text-slate-500`}>Nothing scheduled.</div>
          )}
        </section>
      ) : view === 'week' ? (
        (events.length ? <DayGroups events={events} rsvps={rsvps} setRsvp={setRsvp} groupNames={groupNames} roles={roles} /> : <div className={`${card} p-5 text-center text-sm font-semibold text-slate-500`}>Nothing scheduled this week.</div>)
      ) : (
        <>
          <div className="flex p-0.5 rounded-xl bg-white border border-slate-200 w-fit">
            {(['all', 'open'] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFilter(f)} className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${filter === f ? 'bg-[#1746b8] text-white' : 'text-slate-600'}`}>
                {f === 'all' ? 'Next 90 Days' : 'Needs Response'}
              </button>
            ))}
          </div>
          {listEvents.length ? (
            <DayGroups events={listEvents} rsvps={rsvps} setRsvp={setRsvp} groupNames={groupNames} roles={roles} />
          ) : (
            <div className={`${card} p-6 text-center text-sm font-semibold text-slate-500`}>{filter === 'open' ? 'You’re all caught up.' : 'Nothing on your schedule.'}</div>
          )}
        </>
      )}
    </div>
  )
}
