import type { SupabaseClient } from '@supabase/supabase-js'
import { isTeamLiftWorkout, kindOf, type LiftWorkout } from '@/lib/schedule'

export type NotifySettings = {
  event: { on: boolean; minutes: number; kinds: Record<string, boolean>; coaches: boolean }
  checkin: { on: boolean; time: string; title: string; body: string }
  defaults: Record<string, boolean>
}
export const DEFAULT_NOTIFY: NotifySettings = {
  event: { on: true, minutes: 15, kinds: { game: true, practice: true, lift: true, program: true, deadline: false, workout: true }, coaches: false },
  checkin: { on: true, time: '19:30', title: 'Readiness Check-In', body: "You haven't done today's check-in yet. It takes 30 seconds." },
  defaults: { events: true, eventEdits: false, workouts: true, workoutEdits: false, assignments: true, plans: false, dow: true, tools: true },
}
export const mergeNotify = (s: Partial<NotifySettings> | null | undefined): NotifySettings => ({
  event: { ...DEFAULT_NOTIFY.event, ...(s?.event || {}), kinds: { ...DEFAULT_NOTIFY.event.kinds, ...(s?.event?.kinds || {}) } },
  checkin: { ...DEFAULT_NOTIFY.checkin, ...(s?.checkin || {}) },
  defaults: { ...DEFAULT_NOTIFY.defaults, ...(s?.defaults || {}) },
})

/** "3:45 PM", "3:45pm", "15:45" → minutes after midnight; anything else (TBA, blank) → null */
export function parseClock(t: string | null | undefined): number | null {
  const m = (t || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?$/i)
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] || 0)
  const ap = m[3]?.toLowerCase()
  if (ap === 'p' && h < 12) h += 12
  if (ap === 'a' && h === 12) h = 0
  if (h > 23 || min > 59) return null
  return h * 60 + min
}
export const clockLabel = (mins: number) => {
  const h = Math.floor(mins / 60),
    m = mins % 60
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Portland date and minutes-after-midnight right now */
export function portlandNow(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(d)
      .map((x) => [x.type, x.value])
  )
  return { date: `${p.year}-${p.month}-${p.day}`, mins: (Number(p.hour) % 24) * 60 + Number(p.minute) }
}

export type PlannedReminder = { key: string; kind: string; title: string; body: string; url: string; ids: string[]; sendAt: number; start?: number }

/** Every automatic reminder for one Portland day: who gets what, and at what minute */
export async function planAutoNotify(admin: SupabaseClient, date: string, s: NotifySettings) {
  const [{ data: players }, { data: coaches }, { data: gm }, { data: events }, { data: wos }, { data: checks }] = await Promise.all([
    admin.from('profiles').select('id').eq('role', 'player').eq('is_active', true).eq('has_login', true).eq('is_alumni', false),
    admin.from('profiles').select('id').eq('role', 'coach').eq('is_active', true).eq('has_login', true),
    admin.from('group_members').select('group_id, athlete_id'),
    admin.from('team_schedule').select('id, title, event_type, start_time, location, group_ids, is_cancelled').eq('event_date', date),
    admin.from('workouts').select('id, title, workout_date, group_id, program_kind, start_time, location').eq('paused', false).eq('workout_date', date).not('start_time', 'is', null),
    admin.from('daily_checkins').select('athlete_id').eq('check_date', date).not('sleep_quality', 'is', null),
  ])
  const playerIds = new Set((players || []).map((p) => p.id as string))
  const coachIds = new Set((coaches || []).map((p) => p.id as string))
  const members = new Map<number, string[]>()
  ;(gm || []).forEach((m) => members.set(m.group_id as number, [...(members.get(m.group_id as number) || []), m.athlete_id as string]))
  const audience = (groups: number[] | null | undefined) => {
    const pool = groups?.length ? [...new Set(groups.flatMap((g) => members.get(g) || []))] : [...playerIds, ...coachIds]
    return pool.filter((id) => playerIds.has(id) || (s.event.coaches && coachIds.has(id)))
  }
  const out: PlannedReminder[] = []
  if (s.event.on) {
    const lead = Math.max(1, Math.min(240, Number(s.event.minutes) || 15))
    const liveEvents = (events || []).filter((e) => !e.is_cancelled)
    const liftDay = liveEvents.some((e) => kindOf(e.event_type as string) === 'lift')
    for (const e of liveEvents) {
      const k = kindOf(e.event_type as string)
      const start = parseClock(e.start_time as string)
      if (start == null || !s.event.kinds[k]) continue
      out.push({ key: `ev:${e.id}:${date}`, kind: k, title: `${e.title} in ${lead} min`, body: `${clockLabel(start)}${e.location ? ` · ${e.location}` : ''}`, url: '/calendar', ids: audience(e.group_ids as number[] | null), sendAt: start - lead, start })
    }
    for (const w of wos || []) {
      const lift = w.program_kind === 'lifting'
      if (lift ? !s.event.kinds.lift || liftDay || !isTeamLiftWorkout(w as LiftWorkout) : !s.event.kinds.workout) continue
      const start = parseClock(w.start_time as string)
      if (start == null) continue
      const title = lift ? 'Team Lift' : (w.title as string)
      out.push({ key: `wo:${w.id}:${date}`, kind: lift ? 'lift' : 'workout', title: `${title} in ${lead} min`, body: `${clockLabel(start)}${w.location ? ` · ${w.location}` : ''}`, url: '/', ids: audience(w.group_id ? [w.group_id as number] : null), sendAt: start - lead, start })
    }
  }
  if (s.checkin.on) {
    const at = parseClock(s.checkin.time) ?? 19 * 60 + 30
    const done = new Set((checks || []).map((c) => c.athlete_id as string))
    out.push({ key: `checkin:${date}`, kind: 'checkin', title: s.checkin.title || 'Readiness Check-In', body: s.checkin.body || '', url: '/', ids: [...playerIds].filter((id) => !done.has(id)), sendAt: at })
  }
  return out.sort((a, b) => a.sendAt - b.sendAt)
}
