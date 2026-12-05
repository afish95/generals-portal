import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'
import { notifyPeople } from '@/lib/pushServer'
import { mergeNotify, planAutoNotify, portlandNow } from '@/lib/autoNotify'

// Automatic reminders (every 5 min from a Supabase scheduled job): event reminders N minutes before start,
// and the evening check-in nudge. Each reminder is logged once in auto_notify_log, so it never sends twice.
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) return Response.json({ error: 'Missing service key' }, { status: 500 })
  const admin = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: row } = await admin.from('notify_settings').select('settings').eq('id', 1).maybeSingle()
  const s = mergeNotify(row?.settings)
  const now = portlandNow()
  const plan = await planAutoNotify(admin, now.date, s)
  const sent: { key: string; recipients: number }[] = []
  for (const r of plan) {
    // due: past its send time, and (events) not started yet / (nudge) before 11 PM
    const due = now.mins >= r.sendAt && (r.start != null ? now.mins < r.start : now.mins < 23 * 60)
    if (!due || !r.ids.length) continue
    // claim it first so overlapping runs can't double-send
    const { error } = await admin.from('auto_notify_log').insert({ key: r.key, recipients: r.ids.length })
    if (error) continue
    await notifyPeople(admin, r.ids, { title: r.title, body: r.body, url: r.url, tag: r.key, kind: 'reminder' })
    sent.push({ key: r.key, recipients: r.ids.length })
  }
  return Response.json({ ok: true, at: now, sent })
}
