import type { SupabaseClient } from '@supabase/supabase-js'
import { sendWebPush } from '@/lib/webpush'

/** Server only: in-app notification + push to these people. Drops dead push subscriptions. */
export async function notifyPeople(admin: SupabaseClient, ids: string[], msg: { title: string; body: string; url: string; tag: string; kind?: string }) {
  if (!ids.length) return { recipients: 0, pushed: 0 }
  await admin.from('notifications').insert(ids.map((profile_id) => ({ profile_id, kind: msg.kind || 'reminder', title: msg.title, body: msg.body, url: msg.url })))
  const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').in('profile_id', ids)
  const results = await Promise.allSettled(
    (subs || []).map(async (s) => {
      const status = await sendWebPush(s, { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag })
      if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
      if (status >= 400) throw new Error(`push ${status}`)
    })
  )
  return { recipients: ids.length, pushed: results.filter((r) => r.status === 'fulfilled').length }
}
