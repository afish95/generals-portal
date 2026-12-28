import type { SupabaseClient } from '@supabase/supabase-js'
import { sendWebPush } from '@/lib/webpush'

/** What a notification asks for. It leaves Needs You by itself once the real record says it's done (notification_open in the database). */
export type Need = 'mech' | 'screen' | 'rsvp' | 'checkin' | 'weigh' | 'testscreen' | 'testmech' | 'mechdue'
export type InboxRow = { title: string; body: string; url: string; need?: Need; /** what it's about: 'mech:12', 'event:40', 'since:2026-12-28' */ refs?: string[]; due?: string; /** the player it's about */ who?: string }

/**
 * Saves it in everyone's Notifications tab and pushes it to their phones.
 * `rows`: what the tab shows, when it isn't the push itself (one push, two things to do).
 * `quiet`: people who get the row but no push, like the coach who just did it.
 */
export async function notifyPeople(admin: SupabaseClient, ids: string[], msg: InboxRow & { tag: string; kind?: string; rows?: InboxRow[]; quiet?: string[] }) {
  if (!ids.length) return { recipients: 0, pushed: 0 }
  const rows = msg.rows ?? [msg]
  await admin.from('notifications').insert(
    ids.flatMap((profile_id) => rows.map((r) => ({ profile_id, kind: msg.kind || 'reminder', title: r.title, body: r.body, url: r.url, need: r.need ?? null, refs: r.refs ?? null, due: r.due ?? null, who: r.who ?? null })))
  )
  const loud = ids.filter((id) => !msg.quiet?.includes(id))
  const { data: subs } = loud.length ? await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').in('profile_id', loud) : { data: [] }
  const results = await Promise.allSettled(
    (subs || []).map(async (s) => {
      const status = await sendWebPush(s, { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag })
      if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
      if (status >= 400) throw new Error(`push ${status}`)
    })
  )
  return { recipients: ids.length, pushed: results.filter((r) => r.status === 'fulfilled').length }
}

/** The end of a day in Portland */
export const dayEnd = (day: string) => `${day}T23:59:59-08:00`
