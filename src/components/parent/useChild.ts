'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { mergeTeamLifts, visibleTo, type LiftWorkout, type ScheduleEvent } from '@/lib/schedule'

/** The player's groups and the team events they're part of between two dates (cancelled ones dropped). */
export function useChildEvents(childId: string | undefined, from: string, to: string) {
  const [events, setEvents] = useState<ScheduleEvent[] | null>(null)
  useEffect(() => {
    if (!childId) return
    let cancelled = false
    const sb = createClient()
    Promise.all([
      sb.from('group_members').select('group_id').eq('athlete_id', childId),
      sb.from('team_schedule').select('*').gte('event_date', from).lte('event_date', to).order('event_date').order('start_time'),
      sb.from('workouts').select('id, workout_date, group_id, program_kind, start_time, end_time, location, location_url, notes').eq('program_kind', 'lifting').eq('paused', false).gte('workout_date', from).lte('workout_date', to),
    ]).then(([{ data: gm }, { data: ev }, { data: lw }]) => {
      if (cancelled) return
      const mine = new Set(((gm as { group_id: number }[]) || []).map((g) => g.group_id))
      const merged = mergeTeamLifts(((ev as ScheduleEvent[]) || []).filter((e) => !e.is_cancelled), (lw as LiftWorkout[]) || [])
      setEvents(merged.filter((e) => visibleTo(e, mine)).sort((a, b) => a.event_date.localeCompare(b.event_date)))
    })
    return () => {
      cancelled = true
    }
  }, [childId, from, to])
  return events
}
