import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'
import { driveSig } from '@/lib/driveSign'

// GET /api/drive-video?id=<Google Drive file id>
// Streams a drill's Google Drive video so the phone's own video player can play it
// (Drive's embedded player covers small frames with its controls). Passes Range requests through,
// which iPhones need. Only serves files that are linked as a drill or announcement video.

const allowed = new Map<string, boolean>()

async function isLinked(id: string) {
  if (allowed.has(id)) return allowed.get(id)!
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  // Preview builds have no service key; production checks the link list
  if (!key) return true
  const admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const [{ data: ex }, { data: an }] = await Promise.all([
    admin.from('exercises').select('id').ilike('video_url', `%${id}%`).limit(1),
    admin.from('announcements').select('id').ilike('video_url', `%${id}%`).limit(1),
  ])
  const ok = !!(ex?.length || an?.length)
  allowed.set(id, ok)
  return ok
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams
  const id = params.get('id') || ''
  if (!/^[\w-]{20,80}$/.test(id)) return new Response('Bad id', { status: 400 })
  // A coach's Compare video carries a signature; everything else must be a linked drill or announcement video
  const sig = params.get('sig')
  const signed = !!sig && sig === driveSig(id)
  if (!signed && !(await isLinked(id))) return new Response('Not found', { status: 404 })

  const range = req.headers.get('range')
  const upstream = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, {
    headers: range ? { Range: range } : {},
    redirect: 'follow',
    cache: 'no-store',
  })
  const type = upstream.headers.get('content-type') || ''
  if (!upstream.ok || type.includes('text/html') || !upstream.body) {
    // Not shared publicly, too big for direct download, or Drive refused
    return new Response('Drive would not stream this file', { status: 502 })
  }
  const headers = new Headers()
  headers.set('Content-Type', type.startsWith('video/') ? type : 'video/mp4')
  headers.set('Accept-Ranges', 'bytes')
  headers.set('Cache-Control', 'public, max-age=86400')
  for (const h of ['content-length', 'content-range']) {
    const v = upstream.headers.get(h)
    if (v) headers.set(h, v)
  }
  return new Response(upstream.body, { status: upstream.status, headers })
}
