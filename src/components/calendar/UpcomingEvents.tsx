'use client'

import EditEventButton, { useScheduleVersion } from '@/components/EditEventButton'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, MapPin, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { localDate } from '@/lib/training'
import { KIND_STYLE, gameDayLine, kindOf, mergeTeamLifts, visibleTo, type LiftWorkout, type ScheduleEvent } from '@/lib/schedule'
import { rsvpable, useMyRsvps } from '@/lib/rsvp'
import { useOpponents } from '@/lib/opponents'
import { Grow } from '@/components/motion'
import OpponentBadge from '@/components/OpponentBadge'
import RsvpButtons from '@/components/RsvpButtons'
import DirectionsButton from '@/components/DirectionsButton'
import PlayerRollCall from '@/components/coach/PlayerRollCall'
import CoachRollCall from '@/components/staff/CoachRollCall'

const PAGE = 15
/** "3:45 PM" → minutes, for ordering a day's events (no time = end of day) */
const toMin = (t?: string | null) => {
  const m = (t || '').match(/(\d{1,2}):(\d{2})\s*([AP]M)?/i)
  if (!m) return 24 * 60
  let h = Number(m[1]) % 12
  if ((m[3] || '').toUpperCase() === 'PM') h += 12
  return h * 60 + Number(m[2])
}

/**
 * GameChanger-style list of every upcoming game, practice and program event (the ones you can RSVP for),
 * grouped by month. Tap a row to open it in place: place + Directions, Going / Can't Go, and for coaches who's coming.
 * `athleteId` limits it to that player's groups (players, parents); coaches see every event.
 */
export default function UpcomingEvents({ athleteId, refreshKey = 0 }: { athleteId?: string; refreshKey?: number }) {
  const { profile, isCoach, isParent, viewAs } = useProfile()
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null)
  const [groups, setGroups] = useState<Map<number, string>>(new Map())
  const [open, setOpen] = useState<number | null>(null)
  const [count, setCount] = useState(PAGE)
  const opps = useOpponents()
  const scheduleV = useScheduleVersion()
  // Load only once the list is near the screen (it sits under the calendar), so opening the Calendar asks for less
  const box = useRef<HTMLDivElement | null>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near || !box.current) return
    if (typeof IntersectionObserver === 'undefined') return setNear(true)
    const io = new IntersectionObserver((es) => es.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '400px' })
    io.observe(box.current)
    // backup: load anyway after 2 s (still out of the first-second rush when the Calendar opens)
    const t = setTimeout(() => setNear(true), 2000)
    return () => {
      io.disconnect()
      clearTimeout(t)
    }
  }, [near])
  const answering = !isParent && !viewAs.active && !profile.is_alumni
  const { get } = useMyRsvps(answering ? profile.id : null)

  useEffect(() => {
    if (!near) return
    const supabase = createClient()
    let off = false
    ;(async () => {
      const [{ data: ev }, { data: gs }, mine, { data: lw }] = await Promise.all([
        supabase
          .from('team_schedule')
          .select('id, title, event_type, event_date, start_time, end_time, location, location_url, group_ids, is_cancelled, opponent_id, notes, arrive_time, depart_time, uniform, series_id')
          .gte('event_date', localDate())
          .order('event_date')
          .order('start_time')
          .limit(400),
        supabase.from('team_groups').select('id, name'),
        athleteId ? supabase.from('group_members').select('group_id').eq('athlete_id', athleteId) : Promise.resolve({ data: null }),
        // Team Lifts come from the lifting program (a lifting day with a time or place)
        supabase
          .from('workouts')
          .select('id, workout_date, group_id, program_kind, start_time, end_time, location, location_url, notes')
          .eq('program_kind', 'lifting')
          .eq('paused', false)
          .gte('workout_date', localDate())
          .order('workout_date')
          .limit(400),
      ])
      if (off) return
      const myGroups = athleteId ? new Set((((mine as { data: unknown }).data as { group_id: number }[]) || []).map((g) => g.group_id)) : null
      setGroups(new Map(((gs as { id: number; name: string }[]) || []).map((g) => [g.id, g.name])))
      const today = localDate()
      // RSVP events, plus Team Lifts (scheduled lift events and program Team Lift days; no RSVP for those)
      const isLift = (e: ScheduleEvent) => kindOf(e.event_type) === 'lift' && !e.is_cancelled && e.event_date >= today
      const all = mergeTeamLifts(((ev as ScheduleEvent[]) || []).filter((e) => !e.is_cancelled), (lw as LiftWorkout[]) || [])
      setEvents(
        all
          .filter((e) => (rsvpable(e) || isLift(e)) && visibleTo(e, myGroups))
          .sort((a, b) => a.event_date.localeCompare(b.event_date) || toMin(a.start_time) - toMin(b.start_time))
      )
    })()
    return () => {
      off = true
    }
  }, [athleteId, refreshKey, scheduleV, near])

  const months = useMemo(() => {
    const out: { label: string; rows: ScheduleEvent[] }[] = []
    ;(events || []).slice(0, count).forEach((e) => {
      const label = new Date(e.event_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      if (out[out.length - 1]?.label !== label) out.push({ label, rows: [] })
      out[out.length - 1].rows.push(e)
    })
    return out
  }, [events, count])

  if (!events)
    return (
      <div ref={box} className="rounded-3xl bg-white border border-slate-200 py-8 text-center text-sm font-bold text-slate-400">
        Loading upcoming events…
      </div>
    )
  const who = (e: ScheduleEvent) => (e.group_ids?.length ? e.group_ids.map((g) => groups.get(g) || 'Group').join(', ') : 'Whole Program')

  return (
    <section className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden">
      <div className="flex items-center gap-2 px-4 pt-4 pb-3">
        <h2 className="flex-1 text-lg font-black text-slate-900">Upcoming Events</h2>
        <span className="text-[11px] font-bold text-slate-400">{events.length} scheduled</span>
      </div>
      {!events.length && <p className="px-4 pb-5 text-sm font-semibold text-slate-400">Nothing on the schedule yet.</p>}
      {months.map((m) => (
        <div key={m.label}>
          <div className="px-4 py-2 bg-[#eef3fb] text-sm font-extrabold text-slate-500">{m.label}</div>
          <ul className="gen-stage divide-y divide-slate-100">
            {m.rows.map((e) => {
              const d = new Date(e.event_date + 'T12:00:00')
              const k = KIND_STYLE[kindOf(e.event_type)]
              const isOpen = open === e.id
              const asks = rsvpable(e)
              const mine = answering && asks ? get(e.id) : null
              const opp = e.opponent_id ? opps.get(e.opponent_id) : null
              const gameDay = gameDayLine(e)
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen} className="w-full flex items-center gap-3 px-4 py-3 text-left cursor-pointer">
                    <div className="w-11 shrink-0 text-center">
                      <div className="text-[11px] font-bold uppercase text-slate-500">{d.toLocaleDateString('en-US', { weekday: 'short' })}</div>
                      <div className="text-2xl leading-none font-black text-slate-900">{d.getDate()}</div>
                    </div>
                    <span className={`w-1 self-stretch rounded-full ${k.bar}`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-500 truncate">
                        {k.label} · {who(e)}
                      </div>
                      <div className="text-[15px] font-extrabold text-slate-900 truncate">{e.title}</div>
                    </div>
                    {opp && <OpponentBadge opp={opp} size={28} className="shrink-0" />}
                    <div className="shrink-0 text-right space-y-1">
                      <div className="text-sm font-bold text-slate-700">{e.start_time || 'TBA'}</div>
                      {answering &&
                        asks &&
                        (mine === 'present' ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-emerald-700">
                            <Check className="w-3 h-3" strokeWidth={3} /> Going
                          </span>
                        ) : mine === 'absent' ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-red-600">
                            <X className="w-3 h-3" strokeWidth={3} /> Can’t Go
                          </span>
                        ) : (
                          <span className="inline-flex px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">RSVP</span>
                        ))}
                    </div>
                    <ChevronDown className={`w-4 h-4 shrink-0 text-slate-300 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <Grow>
                      <div className="px-4 pb-4 pl-[4.75rem] space-y-2 text-xs text-slate-600">
                        {e.start_time && (
                          <div className="font-semibold">
                            {e.start_time}
                            {e.end_time ? ` – ${e.end_time}` : ''}
                          </div>
                        )}
                        {gameDay && <div className="font-semibold text-slate-700">{gameDay}</div>}
                        {e.location && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="flex items-center gap-1 font-semibold min-w-0">
                              <MapPin className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{e.location}</span>
                            </span>
                            <DirectionsButton e={e} compact />
                          </div>
                        )}
                        {e.notes && <p className="whitespace-pre-line">{e.notes}</p>}
                        <RsvpButtons e={e} compact />
                        {isCoach && !viewAs.active && asks && <PlayerRollCall e={e} />}
                        {isCoach && !viewAs.active && asks && <CoachRollCall e={e} />}
                        {!asks && <p className="text-[11px] font-semibold text-slate-400">No RSVP needed.</p>}
                        <EditEventButton e={e} />
                      </div>
                    </Grow>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {events.length > count && (
        <button type="button" onClick={() => setCount((c) => c + PAGE * 2)} className="w-full min-h-12 border-t border-slate-100 text-sm font-extrabold text-[#1746b8] cursor-pointer">
          Show More ({events.length - count})
        </button>
      )}
    </section>
  )
}
