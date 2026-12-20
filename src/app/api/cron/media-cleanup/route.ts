import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'

// Nightly: delete chat videos older than 30 days to keep storage small (Coach, Dec 2; 90 → 30 days Dec 20 to stay on the free plan).
// The message stays and reads "Video expired"; breakdowns made from it keep their voice-over.
// Called by the Supabase scheduled job media-cleanup (10:17 UTC).
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) return Response.json({ error: 'Missing service key' }, { status: 500 })
  const admin = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  let removed = 0
  for (let round = 0; round < 10; round++) {
    const { data, error } = await admin.rpc('chat_videos_to_expire', { p_days: 30 })
    if (error) return Response.json({ error: error.message }, { status: 500 })
    const paths = [...new Set(((data as { path: string }[]) || []).map((r) => r.path).filter(Boolean))]
    if (!paths.length) break
    for (let i = 0; i < paths.length; i += 100) {
      const batch = paths.slice(i, i + 100)
      const { error: rmErr } = await admin.storage.from('chat-media').remove(batch)
      if (rmErr) return Response.json({ error: rmErr.message, removed }, { status: 500 })
      await admin.rpc('mark_chat_videos_expired', { p_paths: batch })
      removed += batch.length
    }
  }
  return Response.json({ ok: true, removed })
}
