'use client'

import EditEventButton, { useScheduleVersion } from '@/components/EditEventButton'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { localDate, prettyDate } from '@/lib/training'
import { KIND_STYLE, kindOf, timeRange, type ScheduleEvent } from '@/lib/schedule'
import { rsvpable } from '@/lib/rsvp'
import PlayerRollCall from '@/components/coach/PlayerRollCall'
import CoachRollCall from '@/components/staff/CoachRollCall'
import RsvpButtons from '@/components/RsvpButtons'
import LoadRetry from '@/components/LoadRetry'

const RANGES = [
  { days: 7, label: 'Next 7 Days' },
  { days: 30, label: 'Next 30 Days' },
  { days: 120, label: 'All Upcoming' },
] as const
type Kind = 'all' | 'game' | 'practice' | 'program'

/** Coach Office → Schedule → RSVPs: every upcoming game, practice and program event with who's going, who can't, who hasn't answered. */
export default function RsvpsTab({ groups }: { groups: { id: number; name: string }[] }) {
  const [days, setDays] = useState<number>(30)
  const [kind, setKind] = useState<Kind>('all')
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null)
  const [error, setError] = useState(false)
  const [tick, setTick] = useState(0)
  const scheduleV = useScheduleVersion()
  useEffect(() => {
    const today = localDate()
    const end = new Date(today + 'T12:00:00')
    end.setDate(end.getDate() + days)
    setEvents(null)
    setError(false)
    createClient()
      .from('team_schedule')
      .select('id, title, event_type, event_date, start_time, end_time, location, location_url, group_ids, is_cancelled, series_id')
      .gte('event_date', today)
      .lte('event_date', end.toISOString().slice(0, 10))
      .order('event_date')
      .order('start_time')
      .then(({ data, error: err }) => {
        if (err) return setError(true)
        setEvents(((data as ScheduleEvent[]) || []).filter(rsvpable))
      })
  }, [days, tick, scheduleV])
  const gName = new Map(groups.map((g) => [g.id, g.name]))
  const shown = (events || []).filter((e) => kind === 'all' || kindOf(e.event_type) === kind)
  const chip = (on: boolean) => `min-h-9 px-3.5 rounded-full text-xs font-extrabold cursor-pointer ${on ? 'bg-[#1746b8] text-white' : 'bg-white border border-slate-200 text-slate-600'}`
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-900 lg:hidden">RSVPs</h2>
        <p className="lg:hidden text-xs font-semibold text-slate-500">Who’s going to every game, practice and program event. Players answer on Home, the Calendar or the Day Plan.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {RANGES.map((r) => (
          <button key={r.days} type="button" onClick={() => setDays(r.days)} className={chip(days === r.days)}>
            {r.label}
          </button>
        ))}
        <span className="w-px bg-slate-200 mx-1" />
        {(['all', 'game', 'practice', 'program'] as Kind[]).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={chip(kind === k)}>
            {k === 'all' ? 'All' : KIND_STYLE[k].group}
          </button>
        ))}
      </div>
      {error && <LoadRetry what="upcoming events" onRetry={() => setTick((n) => n + 1)} />}
      {!events && !error && <div className="py-10 text-center text-sm font-bold text-slate-400">Loading events…</div>}
      {events && !shown.length && <div className="py-10 text-center text-sm font-bold text-slate-400">No upcoming events in this range.</div>}
      <div className="grid grid-cols-1 lg:grid-cols-2 min-[1500px]:grid-cols-3 gap-3 [&>*]:min-w-0">
        {shown.map((e) => {
          const k = KIND_STYLE[kindOf(e.event_type)]
          return (
            <div key={e.id} className={`rounded-2xl bg-white border border-slate-200 border-l-4 ${k.stripe} p-3 space-y-2`}>
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">{e.title}</div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {prettyDate(e.event_date, { weekday: 'short', month: 'short', day: 'numeric' })}
                    {e.start_time ? ` · ${timeRange(e)}` : ' · Time TBA'}
                    {' · '}
                    {e.group_ids?.length ? e.group_ids.map((g) => gName.get(g) || 'Group').join(', ') : 'Whole Program'}
                  </div>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${k.tone}`}>{k.label}</span>
              </div>
              <PlayerRollCall e={e} />
              <CoachRollCall e={e} />
              <RsvpButtons e={e} compact />
              <EditEventButton e={e} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
