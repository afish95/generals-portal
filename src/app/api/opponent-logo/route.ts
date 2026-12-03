import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'

// Opponent logos live on other sites (OSAA, Wikipedia, school sites), which don't let the browser read them
// into a graphic. This serves an opponent's logo from our own domain so Graphics can embed it in the PNG.
// Only logos already saved on an opponent can be fetched (no open proxy).
export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get('id'))
  if (!Number.isInteger(id) || id <= 0) return new Response('Bad id', { status: 400 })
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return new Response('Not configured', { status: 503 })
  const admin = createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data } = await admin.from('opponents').select('logo_url').eq('id', id).maybeSingle()
  const url = data?.logo_url as string | undefined
  if (!url || !/^https:\/\//i.test(url)) return new Response('No logo', { status: 404 })
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (GeneralsBaseball logo fetch)', Accept: 'image/*' }, redirect: 'follow', signal: AbortSignal.timeout(8000) })
    const type = res.headers.get('content-type') || ''
    if (!res.ok || !type.startsWith('image/')) return new Response('Logo unavailable', { status: 502 })
    const buf = await res.arrayBuffer()
    if (buf.byteLength > 4_000_000) return new Response('Logo too large', { status: 413 })
    return new Response(buf, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400' } })
  } catch {
    return new Response('Logo unavailable', { status: 502 })
  }
}
