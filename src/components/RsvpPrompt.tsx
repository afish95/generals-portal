'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useProfile } from '@/components/shell/AppShell'
import { prettyDate, localDate } from '@/lib/training'
import { KIND_STYLE, kindOf, timeRange, visibleTo, type ScheduleEvent } from '@/lib/schedule'
import { rsvpable, useMyRsvps } from '@/lib/rsvp'
import RsvpButtons from '@/components/RsvpButtons'

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Player Home: games, practices and program events in the next 2 weeks that still need a Going / Can't Go. Hidden when there are none. */
export default function RsvpPrompt() {
  const { profile, viewAs } = useProfile()
  const me = viewAs.active ? null : profile.id
  const { get, ready } = useMyRsvps(me)
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null)
  useEffect(() => {
    if (!me) return
    const supabase = createClient()
    const today = localDate()
    ;(async () => {
      const [{ data: ev }, { data: gm }] = await Promise.all([
        supabase
          .from('team_schedule')
          .select('id, title, event_type, event_date, start_time, end_time, location, location_url, group_ids, is_cancelled')
          .gte('event_date', today)
          .lte('event_date', addDays(today, 14))
          .order('event_date'),
        supabase.from('group_members').select('group_id').eq('athlete_id', me),
      ])
      const mine = new Set(((gm as { group_id: number }[]) || []).map((g) => g.group_id))
      setEvents(((ev as ScheduleEvent[]) || []).filter((e) => rsvpable(e) && visibleTo(e, mine)))
    })()
  }, [me])
  // The list is fixed when it first loads, so a row stays (showing the answer) after you tap it
  const asked = useRef<ScheduleEvent[] | null>(null)
  if (me && events && ready && !asked.current) asked.current = events.filter((e) => !get(e.id))
  const open = asked.current || []
  if (!me || !open.length) return null
  const left = open.filter((e) => !get(e.id)).length
  return (
    <div className="gen-wipe-down rounded-3xl bg-white border border-amber-200 shadow-xs p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
          <CalendarCheck className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-black text-slate-900">{left ? 'RSVP Needed' : 'All Set'}</div>
          <div className="text-[11px] font-semibold text-slate-500">
            {left ? `${left} ${left === 1 ? 'event' : 'events'} in the next 2 weeks` : 'Thanks! Coaches can see your answers.'}
          </div>
        </div>
      </div>
      <ul className="space-y-3">
        {open.slice(0, 3).map((e) => {
          const k = KIND_STYLE[kindOf(e.event_type)]
          return (
            <li key={e.id} className={`border-l-4 ${k.stripe} pl-3 space-y-1.5`}>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900 truncate">{e.title}</div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {prettyDate(e.event_date, { weekday: 'short', month: 'short', day: 'numeric' })}
                  {e.start_time ? ` · ${timeRange(e)}` : ' · Time TBA'}
                </div>
              </div>
              <RsvpButtons e={e} compact />
            </li>
          )
        })}
      </ul>
      {open.length > 3 && <p className="text-[11px] font-semibold text-slate-400">+{open.length - 3} more on the Calendar</p>}
    </div>
  )
}
