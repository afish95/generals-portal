import { createClient } from '@supabase/supabase-js'
import { sendWebPush } from '@/lib/webpush'
import { SUPABASE_URL } from '@/lib/server-auth'

const ATTACH_LABEL: Record<string, string> = { image: '📷 Photo', video: '🎬 Video', file: '📎 File', gif: 'GIF', breakdown: '🎥 Video Breakdown' }
const PUBLISHABLE_KEY = 'sb_publishable_oZ2LGTvtC4RT0ThclPshKw_cjTdvwwg'

// POST /api/messages: send a chat message, then push it to everyone else in the conversation.
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return Response.json({ error: 'Not signed in' }, { status: 401 })

  let input: { conversation_id?: unknown; body?: unknown; attachment?: unknown; reply_to?: unknown }
  try {
    input = await req.json()
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 })
  }
  const conversationId = Number(input.conversation_id)
  const body = typeof input.body === 'string' ? input.body.trim() : ''
  if (!Number.isInteger(conversationId)) return Response.json({ error: 'Missing conversation' }, { status: 400 })
  // Optional photo / video / file (uploaded to chat-media/<conversation>/…) or a GIPHY GIF
  let attachment: Record<string, string | number> | null = null
  let breakdown: Record<string, unknown> | null = null
  const a = input.attachment as Record<string, unknown> | undefined
  if (a && typeof a === 'object') {
    const type = String(a.type || '')
    if (type === 'gif') {
      const url = String(a.url || '')
      if (!/^https:\/\/media[0-9]*\.giphy\.com\//.test(url)) return Response.json({ error: 'Invalid GIF' }, { status: 400 })
      attachment = { type, url, w: Number(a.w) || 0, h: Number(a.h) || 0 }
    } else if (type === 'breakdown') {
      // Coach's Video Breakdown: points at a video in this chat, plus an optional voice-over and the drawing timeline
      const okPath = (p: unknown) => typeof p === 'string' && p.startsWith(`${conversationId}/`) && !p.includes('..')
      if (!okPath(a.video_path) || (a.audio_path != null && !okPath(a.audio_path))) return Response.json({ error: 'Invalid breakdown' }, { status: 400 })
      const pick = ['video_path', 'audio_path', 'mime', 'duration', 'start', 'events', 'still', 'shapes', 'timer', 'view', 'cmp', 'flip']
      const bd: Record<string, unknown> = { type }
      pick.forEach((k) => a[k] !== undefined && (bd[k] = a[k]))
      if (JSON.stringify(bd).length > 400_000) return Response.json({ error: 'Breakdown is too long. Try a shorter recording.' }, { status: 400 })
      breakdown = bd
    } else if (['image', 'video', 'file'].includes(type)) {
      const path = String(a.path || '')
      if (!path.startsWith(`${conversationId}/`) || path.includes('..')) return Response.json({ error: 'Invalid attachment' }, { status: 400 })
      attachment = { type, path, name: String(a.name || '').slice(0, 120), mime: String(a.mime || '').slice(0, 80) }
    }
  }
  if ((!body && !attachment && !breakdown) || body.length > 4000) return Response.json({ error: 'Message must be 1–4000 characters' }, { status: 400 })

  // Insert as the user, so row-level security decides whether they may post here.
  const asUser = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: userData } = await asUser.auth.getUser(token)
  const user = userData?.user
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 })

  if (breakdown) {
    const { data: me } = await asUser.from('profiles').select('role').eq('id', user.id).single()
    if (me?.role !== 'coach') return Response.json({ error: 'Only coaches can send a breakdown' }, { status: 403 })
  }
  // Reply: only to a message in the same conversation (read as the user, so RLS applies)
  let replyTo: number | null = null
  const rid = Number(input.reply_to)
  if (Number.isInteger(rid) && rid > 0) {
    const { data: orig } = await asUser.from('messages').select('id').eq('id', rid).eq('conversation_id', conversationId).maybeSingle()
    if (orig) replyTo = rid
  }
  const { data: msg, error: insErr } = await asUser
    .from('messages')
    .insert({ conversation_id: conversationId, sender_id: user.id, body, attachment: breakdown ?? attachment, reply_to: replyTo })
    .select('id, created_at')
    .single()
  if (insErr || !msg) return Response.json({ error: insErr?.message || 'Could not send' }, { status: 403 })

  // Pushes are best-effort; the message is already saved.
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  let pushed = 0
  if (serviceKey) {
    const admin = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const [{ data: convo }, { data: sender }] = await Promise.all([
      admin.from('conversations').select('kind, title, group_id, member_a, member_b').eq('id', conversationId).single(),
      admin.from('profiles').select('full_name').eq('id', user.id).single(),
    ])
    let recipientIds: string[] = []
    if (convo?.kind === 'direct') {
      recipientIds = [convo.member_a, convo.member_b].filter((x: string) => x && x !== user.id)
    } else if (convo?.kind === 'team') {
      const { data } = await admin.from('profiles').select('id').eq('is_active', true).eq('is_alumni', false).in('role', ['player', 'coach'])
      recipientIds = (data || []).map((r) => r.id as string)
    } else if (convo?.kind === 'group') {
      const [{ data: members }, { data: coaches }] = await Promise.all([
        admin.rpc('group_people', { p_groups: [convo.group_id] }),
        admin.from('profiles').select('id').eq('role', 'coach').eq('is_active', true),
      ])
      recipientIds = [...((members as { athlete_id: string }[] | null) || []).map((m) => m.athlete_id), ...(coaches || []).map((c) => c.id as string)]
    }
    recipientIds = [...new Set(recipientIds)].filter((id) => id !== user.id)

    if (recipientIds.length) {
      const [{ data: subs }, { data: counts }] = await Promise.all([
        admin.from('push_subscriptions').select('id, profile_id, endpoint, p256dh, auth').in('profile_id', recipientIds),
        admin.rpc('unread_counts', { p_ids: recipientIds }),
      ])
      // Each person's unread total, for the number on the app icon
      const unreadBy = new Map(((counts as { profile_id: string; unread: number }[]) || []).map((c) => [c.profile_id, Number(c.unread) || 0]))
      const title = convo?.kind === 'direct' ? sender?.full_name || 'New message' : `${sender?.full_name || 'Someone'} · ${convo?.title || 'Team chat'}`
      const results = await Promise.allSettled(
        (subs || []).map(async (s) => {
          const status = await sendWebPush(s, {
            title,
            body: body ? (body.length > 160 ? `${body.slice(0, 157)}...` : body) : ATTACH_LABEL[String((breakdown ?? attachment)?.type)] || 'Sent an attachment',
            url: '/messages',
            tag: `conv-${conversationId}`,
            badge: unreadBy.get(s.profile_id as string),
          })
          if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
          if (status >= 400) throw new Error(String(status))
        })
      )
      pushed = results.filter((r) => r.status === 'fulfilled').length
    }
  }

  return Response.json({ ok: true, id: msg.id, created_at: msg.created_at, pushed })
}
