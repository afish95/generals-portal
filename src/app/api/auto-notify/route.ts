import { requireCoach } from '@/lib/server-auth'
import { mergeNotify, planAutoNotify, portlandNow } from '@/lib/autoNotify'

// GET /api/auto-notify  Coaches: today's automatic reminders (what goes out, when, to how many) and what already went out.
export async function GET(req: Request) {
  const auth = await requireCoach(req)
  if (!auth.ok) return auth.response
  const { data: row } = await auth.admin.from('notify_settings').select('settings').eq('id', 1).maybeSingle()
  const s = mergeNotify(row?.settings)
  const now = portlandNow()
  const plan = await planAutoNotify(auth.admin, now.date, s)
  const { data: log } = await auth.admin.from('auto_notify_log').select('key, sent_at, recipients').like('key', `%${now.date}`)
  const sent = new Map((log || []).map((l) => [l.key as string, l]))
  return Response.json({
    now,
    items: plan.map((p) => ({ key: p.key, kind: p.kind, title: p.title, body: p.body, sendAt: p.sendAt, recipients: p.ids.length, sent: sent.get(p.key) ?? null })),
  })
}
