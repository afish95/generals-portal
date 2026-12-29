import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'
import type { MechResult } from '@/lib/mechanics'
import { AREA, draftPlan, isStability, readScreen, topTwo, type Screen } from '@/lib/movement'
import { notifyPeople, type InboxRow } from '@/lib/pushServer'
import { suggest } from '@/lib/throwingBoard'

const PUBLISHABLE_KEY = 'sb_publishable_oZ2LGTvtC4RT0ThclPshKw_cjTdvwwg'
type Who = { full_name: string; visible_only_to: string | null; is_alumni: boolean | null }

/** Every coach gets the news. Head coaches also get the thing to do. The coach who saved it gets the row, not the push. */
async function tellCoaches(admin: SupabaseClient, ath: Who, by: string, kind: 'mechanics' | 'movement', tag: string, news: InboxRow, need: Pick<InboxRow, 'need' | 'refs' | 'due'> | null) {
  let q = admin.from('profiles').select('id, coach_access').eq('role', 'coach').eq('is_active', true)
  // a hidden player only alerts the coach who can see him
  if (ath.visible_only_to) q = q.eq('id', ath.visible_only_to)
  const { data } = await q
  const coaches = (data || []) as { id: string; coach_access: string | null }[]
  const head = need ? coaches.filter((c) => c.coach_access === 'full').map((c) => c.id) : []
  const rest = coaches.map((c) => c.id).filter((id) => !head.includes(id) && (id !== by || !!ath.visible_only_to))
  const quiet = ath.visible_only_to ? [] : [by]
  const a = await notifyPeople(admin, head, { ...news, ...need, tag, kind, quiet })
  const b = await notifyPeople(admin, rest, { ...news, tag, kind, quiet })
  return a.recipients + b.recipients
}

/**
 * POST /api/mech-notify
 * { id }      a Mechanics Check was saved: tells the coaches
 * { screen }  a Movement Screen was saved: tells the coaches if his drills need an OK, or something hurt
 * { group }   a head coach put this player in a drill group: tells the player
 * Each only works for something saved in the last few minutes, by the player or a coach.
 */
export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) return Response.json({ error: 'Server setup incomplete' }, { status: 500 })
  const input = ((await req.json().catch(() => null)) || {}) as { id?: unknown; screen?: unknown; group?: unknown }

  const asUser = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: u } = await asUser.auth.getUser(token)
  if (!u?.user) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const uid = u.user.id
  const admin = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: me } = await admin.from('profiles').select('id, role, is_active, coach_access').eq('id', uid).single()
  const none = Response.json({ ok: true, sent: 0 })
  if (!me?.is_active) return none
  const fresh = (at: string) => Date.now() - Date.parse(at) < 5 * 60 * 1000
  const player = async (id: string) => (await admin.from('profiles').select('full_name, visible_only_to, is_alumni').eq('id', id).single()).data as Who | null
  const due = new Date(Date.now() + 21 * 86400000).toISOString()

  if (typeof input.group === 'string') {
    if (me.role !== 'coach' || me.coach_access !== 'full') return none
    const { data: pl } = await admin.from('throwing_placements').select('why, updated_at, board:throwing_boards(status, paused), series:throwing_series(area, progression:progressions!throwing_series_progression_id_fkey(name))').eq('athlete_id', input.group).order('updated_at', { ascending: false }).limit(1).maybeSingle()
    const p = pl as unknown as { why: string | null; updated_at: string; board: { status: string; paused: boolean } | null; series: { area: string | null; progression: { name: string } | null } | null } | null
    if (!p?.series?.progression || p.board?.status !== 'live' || p.board.paused || !fresh(p.updated_at)) return none
    const title = `New Drills: ${p.series.progression.name}`
    // a second tap on the same group doesn't buzz him again
    const { data: dup } = await admin.from('notifications').select('id').eq('profile_id', input.group).eq('title', title).gte('created_at', new Date(Date.now() - 10 * 60000).toISOString()).limit(1)
    if (dup?.length) return none
    const r = await notifyPeople(admin, [input.group], { title, body: p.why || 'On your Day Plan now', url: '/', tag: `group-${input.group}`, kind: 'drills' })
    return Response.json({ ok: true, sent: r.recipients })
  }

  if (Number(input.screen)) {
    const { data } = await admin.from('movement_screens').select('id, athlete_id, created_at, throws, results, status').eq('id', Number(input.screen)).maybeSingle()
    const s = data as unknown as Screen | null
    if (!s || !fresh(s.created_at) || (s.athlete_id !== uid && me.role !== 'coach')) return none
    const ath = await player(s.athlete_id)
    if (!ath) return none
    const list = readScreen(s.results, s.throws)
    const drills = !isStability(s) && s.status === 'draft' && draftPlan(list).length > 0
    const hurt = isStability(s) ? s.results.hurt.length > 0 : list.some((l) => l.level === 'hurt')
    if (!drills && !hurt) return none
    // an alum runs on his own: coaches only hear about pain
    if (ath.is_alumni && !hurt) return none
    const areas = [...new Set(topTwo(list).map((l) => AREA[l.key]))].join(', ')
    const body = hurt ? `Pain reported${areas ? ` · ${areas}` : ''}` : areas
    const news: InboxRow = { title: `Movement Screen: ${ath.full_name}`, body, url: `/messages?tab=notifications&go=screen:${s.athlete_id}`, who: s.athlete_id }
    return Response.json({ ok: true, sent: await tellCoaches(admin, ath, uid, 'movement', `screen-${s.id}`, news, drills ? { need: 'screen', refs: [`screen:${s.id}`], due } : null) })
  }

  const id = Number(input.id) || 0
  if (!id) return Response.json({ error: 'Missing check' }, { status: 400 })
  const { data: chk } = await admin.from('mechanics_checks').select('id, athlete_id, bucket, ceiling_mph, created_at, metrics, extras').eq('id', id).maybeSingle()
  if (!chk || !fresh(chk.created_at) || (chk.athlete_id !== uid && me.role !== 'coach')) return none
  const ath = await player(chk.athlete_id)
  if (!ath || ath.is_alumni) return none
  const velo = (chk.extras as { velo?: number } | null)?.velo
  const left = Math.round(Number(chk.ceiling_mph || 0) * 10) / 10
  const tip = suggest({ metrics: chk.metrics || {}, extras: chk.extras || {} } as MechResult)
  const body = [tip ? tip.why : chk.bucket ? `Focus ${chk.bucket}` : 'On track', chk.bucket && left > 0 ? `${left.toFixed(1)} mph left` : '', velo ? `threw ${velo}` : ''].filter(Boolean).join(' · ')
  const news: InboxRow = { title: `Mechanics Check: ${ath.full_name}`, body, url: `/messages?tab=notifications&go=mech:${chk.athlete_id}`, who: chk.athlete_id }
  return Response.json({ ok: true, sent: await tellCoaches(admin, ath, uid, 'mechanics', `mech-${chk.id}`, news, tip ? { need: 'mech', refs: [`mech:${chk.id}`], due } : null) })
}
