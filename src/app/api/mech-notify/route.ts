import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'
import { notifyPeople } from '@/lib/pushServer'

const PUBLISHABLE_KEY = 'sb_publishable_oZ2LGTvtC4RT0ThclPshKw_cjTdvwwg'

/**
 * POST /api/mech-notify { id }
 * After a Mechanics Check is saved, tells the coaches (in-app + push). Only for a check saved in the
 * last few minutes by the player or a coach. Hidden players (visible_only_to) only alert that coach.
 */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) return Response.json({ error: 'Server setup incomplete' }, { status: 500 })
  let id = 0
  try {
    id = Number((await req.json()).id)
  } catch {}
  if (!id) return Response.json({ error: 'Missing check' }, { status: 400 })

  const asUser = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: u } = await asUser.auth.getUser(token)
  if (!u?.user) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const admin = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  const { data: chk } = await admin.from('mechanics_checks').select('id, athlete_id, bucket, ceiling_mph, created_at, extras').eq('id', id).maybeSingle()
  if (!chk) return Response.json({ ok: true, sent: 0 })
  const { data: me } = await admin.from('profiles').select('id, role, is_active').eq('id', u.user.id).single()
  const allowed = me?.is_active && (chk.athlete_id === u.user.id || me.role === 'coach')
  if (!allowed || Date.now() - Date.parse(chk.created_at) > 5 * 60 * 1000) return Response.json({ ok: true, sent: 0 })

  const { data: ath } = await admin.from('profiles').select('full_name, visible_only_to').eq('id', chk.athlete_id).single()
  let ids: string[]
  if (ath?.visible_only_to) ids = [ath.visible_only_to]
  else {
    const { data: coaches } = await admin.from('profiles').select('id').eq('role', 'coach').eq('is_active', true)
    ids = (coaches || []).map((c) => c.id)
  }
  // a coach saving it doesn't need the alert, unless it's their own hidden test player
  if (!ath?.visible_only_to) ids = ids.filter((x) => x !== u.user.id)
  const velo = (chk.extras as { velo?: number } | null)?.velo
  const left = Math.round(Number(chk.ceiling_mph || 0) * 10) / 10
  const title = `Mechanics Check: ${ath?.full_name || 'A player'}`
  const body = chk.bucket ? `Focus ${chk.bucket} · ${left.toFixed(1)} mph left${velo ? ` · threw ${velo}` : ''}` : `On track${velo ? ` · threw ${velo}` : ''}`
  const r = await notifyPeople(admin, ids, { title, body, url: '/stats', tag: `mech-${chk.id}`, kind: 'mechanics' })
  return Response.json({ ok: true, sent: r.recipients })
}
