import { requireCoach } from '@/lib/server-auth'
import { notifyPeople } from '@/lib/pushServer'

// POST /api/coach-nudge { coach_ids, title, date }  Head coaches remind coaches who haven't answered Present / Absent.
export async function POST(req: Request) {
  const auth = await requireCoach(req)
  if (!auth.ok) return auth.response
  const { data: me } = await auth.admin.from('profiles').select('coach_access').eq('id', auth.userId).single()
  if (me?.coach_access !== 'full') return Response.json({ error: 'Head coaches only' }, { status: 403 })
  const body = (await req.json().catch(() => ({}))) as { coach_ids?: string[]; title?: string; date?: string }
  const ids = (body.coach_ids || []).filter((x) => typeof x === 'string').slice(0, 50)
  if (!ids.length) return Response.json({ recipients: 0, pushed: 0 })
  const { data: coaches } = await auth.admin.from('profiles').select('id').in('id', ids).eq('role', 'coach').eq('is_active', true)
  const res = await notifyPeople(auth.admin, (coaches || []).map((c) => c.id as string), {
    title: 'Are you in?',
    body: `Mark Present or Absent for ${String(body.title || 'an event').slice(0, 80)}${body.date ? ` (${body.date})` : ''}.`,
    url: '/calendar',
    tag: `rsvp-nudge-${body.title}-${body.date}`,
  })
  return Response.json(res)
}
