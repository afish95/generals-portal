import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'
import { dayEnd, notifyPeople } from '@/lib/pushServer'
import { coachInvited, isTeamLiftWorkout, type LiftWorkout } from '@/lib/schedule'

// 7 PM (Portland) reminder for staff coaches who haven't marked Present / Absent for tomorrow.
// Called by Supabase scheduled jobs at 02:00 and 03:00 UTC; only the call that lands at 7 PM Pacific sends.
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) return Response.json({ error: 'Missing service key' }, { status: 500 })

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  )
  const force = new URL(req.url).searchParams.get('force') === '1'
  if (!force && Number(parts.hour) !== 19) return Response.json({ ok: true, skipped: 'not 7 PM in Portland' })
  const today = `${parts.year}-${parts.month}-${parts.day}`
  const tomorrow = new Date(new Date(`${today}T12:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10)

  const admin = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const [{ data: coaches }, { data: gm }, { data: gs }, { data: events }, { data: lifts }, { data: rsvps }] = await Promise.all([
    admin.from('profiles').select('id').eq('role', 'coach').eq('is_active', true).eq('has_login', true).eq('coach_access', 'staff'),
    admin.from('group_members').select('athlete_id, group_id'),
    admin.from('team_groups').select('id, category'),
    admin.from('team_schedule').select('id, title, group_ids, start_time, is_cancelled, event_type').eq('event_date', tomorrow),
    admin.from('workouts').select('id, workout_date, group_id, program_kind, start_time, location').eq('workout_date', tomorrow).eq('program_kind', 'lifting').eq('paused', false),
    admin.from('coach_rsvps').select('user_id, kind, ref_id'),
  ])
  const cat = new Map((gs || []).map((g) => [g.id as number, g.category as string]))
  const groupsOf = new Map<string, Set<number>>()
  ;(gm || []).forEach((m) => groupsOf.set(m.athlete_id as string, (groupsOf.get(m.athlete_id as string) || new Set()).add(m.group_id as number)))
  const answered = new Set((rsvps || []).map((r) => `${r.user_id}:${r.kind}:${r.ref_id}`))
  const hasLiftEvent = (events || []).some((e) => /lift/i.test(e.event_type as string) && !e.is_cancelled)
  const items = [
    ...(events || []).filter((e) => !e.is_cancelled).map((e) => ({ kind: 'event', ref: e.id as number, title: e.title as string, time: e.start_time as string | null, groups: e.group_ids as number[] | null })),
    ...(hasLiftEvent ? [] : ((lifts as LiftWorkout[]) || []).filter(isTeamLiftWorkout).map((w) => ({ kind: 'workout', ref: w.id, title: 'Team Lift', time: w.start_time || null, groups: w.group_id ? [w.group_id] : null }))),
  ]
  let sent = 0
  for (const c of coaches || []) {
    const mine = groupsOf.get(c.id as string) || new Set<number>()
    const open = items.filter((i) => coachInvited(i.groups, mine, cat) && !answered.has(`${c.id}:${i.kind}:${i.ref}`))
    if (!open.length) continue
    const list = open.map((i) => `${i.title}${i.time ? ` ${i.time}` : ''}`).join(', ')
    await notifyPeople(admin, [c.id as string], { title: 'Tomorrow: are you in?', body: `Mark Present or Absent: ${list}`.slice(0, 180), url: '/messages?tab=notifications', tag: `rsvp-${tomorrow}`, need: 'rsvp', refs: open.map((i) => `${i.kind}:${i.ref}`), due: dayEnd(tomorrow) })
    sent++
  }
  return Response.json({ ok: true, coaches: sent })
}
