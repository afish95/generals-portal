import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'
import { coachInvited, isTeamLiftWorkout, minutesOf, visibleTo, type LiftWorkout } from '@/lib/schedule'

// GET /api/calendar-feed?token=…  A private calendar subscription (webcal) with the events this person is part of:
// staff coaches = their invited events, head coaches = everything, players = their teams' events. Updates on its own.

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const ymd = (d: string) => d.replace(/-/g, '')
const hm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}${String(min % 60).padStart(2, '0')}00`
const nextDay = (d: string) => new Date(new Date(`${d}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)

type Ev = { uid: string; date: string; title: string; start?: string | null; end?: string | null; location?: string | null; notes?: string | null }

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token') || ''
  if (!/^[0-9a-f]{20,64}$/.test(token)) return new Response('Not found', { status: 404 })
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return new Response('Not set up', { status: 500 })
  const admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: feed } = await admin.from('calendar_feeds').select('user_id').eq('token', token).maybeSingle()
  if (!feed) return new Response('Not found', { status: 404 })
  const { data: me } = await admin.from('profiles').select('id, role, coach_access, is_active, is_alumni').eq('id', feed.user_id).single()
  if (!me?.is_active || !['coach', 'player'].includes(me.role)) return new Response('Not found', { status: 404 })

  const from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  const to = new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10)
  const [{ data: gm }, { data: gs }, { data: events }, { data: lifts }] = await Promise.all([
    admin.from('group_members').select('group_id').eq('athlete_id', me.id),
    admin.from('team_groups').select('id, category'),
    admin.from('team_schedule').select('id, title, event_date, start_time, end_time, location, notes, group_ids, is_cancelled, event_type, arrive_time, uniform').gte('event_date', from).lte('event_date', to),
    admin.from('workouts').select('id, workout_date, group_id, program_kind, start_time, end_time, location').eq('program_kind', 'lifting').eq('paused', false).gte('workout_date', from).lte('workout_date', to),
  ])
  const mine = new Set((gm || []).map((g) => g.group_id as number))
  const cat = new Map((gs || []).map((g) => [g.id as number, g.category as string]))
  const fits = (groups: number[] | null) =>
    me.is_alumni ? false :
    me.role === 'player' ? visibleTo({ group_ids: groups }, mine) : me.coach_access === 'full' ? true : coachInvited(groups, mine, cat)
  const liftDays = new Set((events || []).filter((e) => /lift/i.test(e.event_type as string) && !e.is_cancelled).map((e) => e.event_date as string))
  const list: Ev[] = [
    ...(events || [])
      .filter((e) => !e.is_cancelled && fits(e.group_ids as number[] | null))
      .map((e) => ({
        uid: `event-${e.id}`,
        date: e.event_date as string,
        title: e.title as string,
        start: e.start_time as string | null,
        end: e.end_time as string | null,
        location: e.location as string | null,
        notes: [e.arrive_time ? `Arrive ${e.arrive_time}` : '', e.uniform ? `Uniform: ${e.uniform}` : '', (e.notes as string) || ''].filter(Boolean).join('\n'),
      })),
    ...((lifts as LiftWorkout[]) || [])
      .filter((w) => isTeamLiftWorkout(w) && !liftDays.has(w.workout_date) && fits(w.group_id ? [w.group_id] : null))
      .map((w) => ({ uid: `lift-${w.id}`, date: w.workout_date, title: 'Team Lift', start: w.start_time, end: w.end_time, location: w.location })),
  ]
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Generals Baseball//Schedule//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Generals Baseball', 'X-WR-TIMEZONE:America/Los_Angeles', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H']
  for (const e of list) {
    const s = minutesOf(e.start)
    const en = minutesOf(e.end)
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@generalsbaseball.org`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(e.title)}`)
    if (s == null) lines.push(`DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd(nextDay(e.date))}`)
    else lines.push(`DTSTART;TZID=America/Los_Angeles:${ymd(e.date)}T${hm(s)}`, `DTEND;TZID=America/Los_Angeles:${ymd(e.date)}T${hm(en != null && en > s ? en : s + 120)}`)
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`)
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return new Response(lines.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=900' } })
}
