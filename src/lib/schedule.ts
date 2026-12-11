export type ScheduleEvent = {
  id: number
  title: string
  event_type: string
  event_date: string
  start_time?: string | null
  end_time?: string | null
  location?: string | null
  /** Exact map link (Apple / Google Maps) for the location */
  location_url?: string | null
  practice_plan?: string | null
  notes?: string | null
  group_ids?: number[] | null
  series_id?: string | null
  opponent_id?: number | null
  plan?: unknown
  is_cancelled?: boolean | null
  /** Game day: when players and coaches arrive, bus / leave time, uniform */
  arrive_time?: string | null
  depart_time?: string | null
  uniform?: string | null
}

export type EventKind = 'game' | 'practice' | 'lift' | 'program' | 'deadline'

export const EVENT_KINDS: { key: EventKind; label: string; type: string }[] = [
  { key: 'game', label: 'Game', type: 'Game' },
  { key: 'practice', label: 'Practice', type: 'practice' },
  { key: 'lift', label: 'Training', type: 'Training' },
  { key: 'program', label: 'Program Event', type: 'Program event' },
  { key: 'deadline', label: 'Deadline', type: 'Deadline' },
]

export const kindOf = (eventType: string | null | undefined): EventKind => {
  const t = (eventType || '').toLowerCase()
  if (t.includes('game')) return 'game'
  if (t.includes('practice')) return 'practice'
  if (t.includes('lift') || t.includes('training')) return 'lift'
  if (t.includes('deadline') || t.includes('cut off')) return 'deadline'
  return 'program'
}

/** Calendar colors (Day Plan rows use the same: stripe + tone; `group` = section title in the coach Day Plan): games red, practices indigo, training events such as team lifts purple, program events (fundraisers, meetings) sky blue, deadlines slate, assigned workouts amber. */
export const KIND_STYLE: Record<EventKind | 'training', { block: string; bar: string; text: string; dot: string; label: string; stripe: string; tone: string; group: string }> = {
  game: { block: 'bg-red-50 border-red-200', bar: 'bg-red-500', text: 'text-red-700', dot: 'bg-red-500', label: 'Game', stripe: 'border-l-red-500', tone: 'bg-red-100 text-red-700', group: 'Games' },
  practice: { block: 'bg-indigo-50 border-indigo-200', bar: 'bg-indigo-600', text: 'text-indigo-700', dot: 'bg-indigo-600', label: 'Practice', stripe: 'border-l-indigo-600', tone: 'bg-indigo-100 text-indigo-700', group: 'Practice' },
  lift: { block: 'bg-purple-50 border-purple-200', bar: 'bg-purple-600', text: 'text-purple-700', dot: 'bg-purple-600', label: 'Training', stripe: 'border-l-purple-600', tone: 'bg-purple-100 text-purple-700', group: 'Training' },
  program: { block: 'bg-sky-50 border-sky-200', bar: 'bg-sky-500', text: 'text-sky-700', dot: 'bg-sky-500', label: 'Program', stripe: 'border-l-sky-500', tone: 'bg-sky-100 text-sky-700', group: 'Program Events' },
  deadline: { block: 'bg-slate-50 border-slate-200', bar: 'bg-slate-500', text: 'text-slate-600', dot: 'bg-slate-500', label: 'Deadline', stripe: 'border-l-slate-500', tone: 'bg-slate-100 text-slate-600', group: 'Deadlines' },
  training: { block: 'bg-amber-50 border-amber-200', bar: 'bg-amber-500', text: 'text-amber-700', dot: 'bg-amber-500', label: 'Workout', stripe: 'border-l-amber-500', tone: 'bg-amber-100 text-amber-700', group: 'Workouts' },
}

/** "3:45 PM" / "15:45" → minutes after midnight (null when there's no time). */
export function minutesOf(t: string | null | undefined): number | null {
  if (!t) return null
  const m = t.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])?$/)
  if (!m) return null
  let h = Number(m[1]) % 24
  const min = Number(m[2] || 0)
  const ap = m[3]?.toUpperCase()
  if (ap === 'PM' && h < 12) h += 12
  if (ap === 'AM' && h === 12) h = 0
  return h * 60 + min
}

/** "15:45" (time input) → "3:45 PM" (how times are stored and shown). */
export function to12h(v: string): string {
  const mins = minutesOf(v)
  if (mins == null) return ''
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** "3:45 PM" → "15:45" for a time input. */
export function to24h(t: string | null | undefined): string {
  const mins = minutesOf(t)
  if (mins == null) return ''
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
}

export const timeRange = (e: Pick<ScheduleEvent, 'start_time' | 'end_time'>) =>
  e.start_time ? (e.end_time ? `${e.start_time} – ${e.end_time}` : e.start_time) : 'All day'

/** Whole-program events (no groups) show for everyone; group events only for members. Coaches see everything. */
export const visibleTo = (e: Pick<ScheduleEvent, 'group_ids'>, myGroups: Set<number> | null) =>
  !myGroups || !e.group_ids || e.group_ids.length === 0 || e.group_ids.some((g) => myGroups.has(g))

/** Grant High School (home field, weight room) */
export const SCHOOL_ADDRESS = '2245 NE 36th Ave, Portland, OR 97212'
/** Directions link for an event: the saved map link, else a Maps search ("Home" = the school; "Away"/"TBA" = none). */
export const mapLink = (e: { location?: string | null; location_url?: string | null }) => {
  if (e.location_url) return e.location_url
  const loc = (e.location || '').trim()
  if (!loc || /^(away|tba|tbd)$/i.test(loc)) return null
  return `https://maps.google.com/?q=${encodeURIComponent(/^home$/i.test(loc) ? `Grant High School, ${SCHOOL_ADDRESS}` : loc)}`
}

/** Where to send a maps app for an event: the place name/address, or null when there isn't one ("Away", "TBA"). */
export const directionsQuery = (e: { location?: string | null; location_url?: string | null }) => {
  const loc = (e.location || '').trim()
  if (/^home$/i.test(loc)) return `Grant High School, ${SCHOOL_ADDRESS}`
  if (loc && !/^(away|tba|tbd)$/i.test(loc)) return loc.replace(/\s+·\s+/g, ', ')
  return e.location_url ? '' : null
}
/** Directions in Google Maps or Apple Maps. A saved map link from the same app is used as is (it may be an exact pin). */
export const directionsUrl = (e: { location?: string | null; location_url?: string | null }, app: 'google' | 'apple') => {
  const url = (e.location_url || '').trim()
  const isApple = /maps\.apple\.com|apple\.co\//i.test(url)
  const isGoogle = /google\.[a-z.]+\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl/i.test(url)
  if (url && app === 'apple' && isApple) return url
  if (url && app === 'google' && isGoogle) return url
  const q = directionsQuery(e)
  if (!q) return url || null
  return app === 'apple'
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(q)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`
}

/** Lifting-program workout fields needed to show a Team Lift */
export type LiftWorkout = { id: number; workout_date: string; group_id: number | null; program_kind?: string | null; start_time?: string | null; end_time?: string | null; location?: string | null; location_url?: string | null; notes?: string | null }
/** A lifting-program day with a time or place (the "Team Lift" workout) */
export const isTeamLiftWorkout = (w: LiftWorkout) => w.program_kind === 'lifting' && !!(w.start_time || w.location)
/** Show a Team Lift program day as a calendar event (negative id = from the program, edited in Programs) */
export const teamLiftEvent = (w: LiftWorkout): ScheduleEvent => ({
  id: -w.id,
  title: 'Team Lift',
  event_type: 'Team lift',
  event_date: w.workout_date,
  start_time: w.start_time || null,
  end_time: w.end_time || null,
  location: w.location || null,
  location_url: w.location_url || null,
  notes: w.notes || null,
  group_ids: w.group_id ? [w.group_id] : null,
})
/** Program Team Lifts as events, skipping days that already have a scheduled lift event (no duplicates) */
export const mergeTeamLifts = <E extends ScheduleEvent>(events: E[], workouts: LiftWorkout[]): ScheduleEvent[] => {
  const liftDays = new Set(events.filter((e) => kindOf(e.event_type) === 'lift' && !e.is_cancelled).map((e) => e.event_date))
  return [...events, ...workouts.filter((w) => isTeamLiftWorkout(w) && !liftDays.has(w.workout_date)).map(teamLiftEvent)]
}

/**
 * Is a staff coach attached to this event? Whole-program events, events for one of their teams or trips
 * (Team / Trip groups), or staff-only events (every group on it is a coach-only group they're in, e.g. Coaching Staff).
 * Position or sub-group sessions (e.g. Varsity Pitchers practice) don't pull staff in, even when Coaching Staff is tagged.
 */
export function coachInvited(eventGroups: number[] | null | undefined, myGroups: Set<number>, category: Map<number, string>) {
  if (!eventGroups?.length) return true
  if (eventGroups.some((g) => myGroups.has(g) && ['Team', 'Trip'].includes(category.get(g) || ''))) return true
  return eventGroups.every((g) => myGroups.has(g) && category.get(g) === 'Custom')
}

/** "Arrive 3:00 PM · Bus 2:15 PM · Gray tops" (game-day details), or '' */
export const gameDayLine = (e: Pick<ScheduleEvent, 'arrive_time' | 'depart_time' | 'uniform'>) =>
  [e.depart_time ? `Bus / Leave ${e.depart_time}` : '', e.arrive_time ? `Arrive ${e.arrive_time}` : '', e.uniform ? `Uniform: ${e.uniform}` : ''].filter(Boolean).join(' · ')
