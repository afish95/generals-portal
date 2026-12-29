import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/server-auth'
import { dayEnd, notifyPeople } from '@/lib/pushServer'
import { mergeNotify, planAutoNotify, portlandNow } from '@/lib/autoNotify'
import { MECH_SINCE } from '@/lib/mechanics'
import { STATUS_COLS, teamStatus, type MRow } from '@/lib/mechStatus'
import { addDays } from '@/lib/training'
import { blockNow, type Board } from '@/lib/throwingBoard'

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
    await notifyPeople(admin, r.ids, { title: r.title, body: r.body, url: r.url, tag: r.key, kind: 'reminder', ...(r.kind === 'checkin' && { need: 'checkin' as const, refs: [`day:${now.date}`], due: dayEnd(now.date) }) })
    sent.push({ key: r.key, recipients: r.ids.length })
  }
  // Throwing Board, Test Week at 4 PM: Monday to everyone, Friday to anyone who hasn't done both. These players skip the 21-day reminder below.
  const onBoard = new Set<string>()
  if (now.mins >= 16 * 60 && now.mins < 16 * 60 + 15) {
    const { data: boards } = await admin.from('throwing_boards').select('*').eq('status', 'live').eq('paused', false).eq('reminders', true).lte('start_date', now.date)
    for (const b of (boards || []) as Board[]) {
      const { data: gm } = await admin.from('group_members').select('athlete_id, profiles!inner(is_active, is_alumni)').eq('group_id', b.group_id).eq('profiles.role', 'player')
      const ids = ((gm || []) as unknown as { athlete_id: string; profiles: { is_active: boolean; is_alumni: boolean | null } }[]).filter((g) => g.profiles.is_active && !g.profiles.is_alumni).map((g) => g.athlete_id)
      ids.forEach((id) => onBoard.add(id))
      const dow = new Date(`${now.date}T12:00:00Z`).getUTCDay()
      if (!ids.length || (dow !== 1 && dow !== 5) || !blockNow(b, now.date).test) continue
      let to = ids
      if (dow === 5) {
        const since = new Date(Date.now() - 4.7 * 86400000).toISOString()
        const [{ data: mc }, { data: ms }] = await Promise.all([
          admin.from('mechanics_checks').select('athlete_id').in('athlete_id', ids).gte('created_at', since),
          admin.from('movement_screens').select('athlete_id').in('athlete_id', ids).gte('created_at', since),
        ])
        const did = (rows: { athlete_id: string }[] | null) => new Set((rows || []).map((r) => r.athlete_id))
        const a = did(mc)
        const c = did(ms)
        to = ids.filter((id) => !a.has(id) || !c.has(id))
      }
      if (!to.length) continue
      const key = `test-week:${b.id}:${now.date}`
      const { error } = await admin.from('auto_notify_log').insert({ key, recipients: to.length })
      if (error) continue
      // one push, two things to do. Each clears on its own.
      const mon = dow === 1 ? now.date : addDays(now.date, -4)
      const test = { url: '/training', refs: [`since:${mon}`], due: dayEnd(addDays(mon, 6)) }
      await notifyPeople(admin, to, {
        title: dow === 1 ? 'Test Week' : 'Test Week: Not Done Yet', body: 'Movement Screen on a Low day, Mechanics Check on your High day.', url: '/messages?tab=notifications', tag: key, kind: 'reminder',
        rows: [
          { ...test, title: 'Test Week: Mechanics Check', body: 'On your High day', need: 'testmech' },
          { ...test, title: 'Test Week: Movement Screen', body: 'About 10 minutes, on a Low day', need: 'testscreen' },
        ],
      })
      sent.push({ key, recipients: to.length })
    }
  }
  // Mechanics Check engine: retest reminders at 4 PM, coach digest Monday 7 AM (each logged once)
  const monday = new Date(`${now.date}T12:00:00Z`).getUTCDay() === 1
  const retestWindow = now.mins >= 16 * 60 && now.mins < 16 * 60 + 15
  const digestWindow = monday && now.mins >= 7 * 60 && now.mins < 7 * 60 + 15
  if (retestWindow || digestWindow) {
    const since = new Date(Date.now() - 200 * 86400000).toISOString()
    const [{ data: rows }, { data: ppl }] = await Promise.all([
      admin.from('mechanics_checks').select(STATUS_COLS).gte('created_at', since).gte('created_at', MECH_SINCE).limit(5000),
      admin.from('profiles').select('id, full_name, is_active, visible_only_to').eq('role', 'player').eq('is_alumni', false),
    ])
    const people = new Map(((ppl || []) as { id: string; full_name: string; is_active: boolean; visible_only_to: string | null }[]).map((p) => [p.id, p]))
    const st = teamStatus((rows || []) as MRow[], now.date).filter((x) => people.get(x.athleteId)?.is_active)
    if (retestWindow) {
      for (const x of st.filter((y) => y.daysLeft === 0 && !onBoard.has(y.athleteId))) {
        const key = `mech-retest:${x.athleteId}:${x.due}`
        const { error } = await admin.from('auto_notify_log').insert({ key, recipients: 1 })
        if (error) continue
        await notifyPeople(admin, [x.athleteId], { title: 'Mechanics Check Due', body: '3 weeks since your last check. Film 3 pitches from both phone spots, same setup as last time.', url: '/messages?tab=notifications&go=mechdue', tag: key, kind: 'reminder', need: 'mechdue', refs: [`since:${now.date}`], due: new Date(Date.now() + 14 * 86400000).toISOString() })
        sent.push({ key, recipients: 1 })
      }
    }
    if (digestWindow) {
      const key = `mech-digest:${now.date}`
      const team = st.filter((x) => !people.get(x.athleteId)?.visible_only_to)
      const need = team.filter((x) => x.needs.length)
      const { error } = await admin.from('auto_notify_log').insert({ key, recipients: 0 })
      if (!error && team.length) {
        const count = (k: string) => need.filter((x) => x.needs.some((n) => n.kind === k)).length
        const parts = [['due', 'retests due'], ['drop', 'real drops'], ['strength', 'velo flat → strength'], ['stuck', 'stuck'], ['quality', 'C-quality'], ['flag', 'new flags']]
          .map(([k, l]) => [count(k), l] as const)
          .filter(([n]) => n > 0)
          .map(([n, l]) => `${n} ${l}`)
        const { data: coaches } = await admin.from('profiles').select('id').eq('role', 'coach').eq('is_active', true)
        const ids = (coaches || []).map((c) => c.id)
        const body = `${team.length - need.length} on track · ${need.length} need you${parts.length ? ` (${parts.join(', ')})` : ''}`
        await notifyPeople(admin, ids, { title: 'Mechanics: This Week', body, url: '/stats?mode=training&tile=mech', tag: key, kind: 'mechanics' })
        sent.push({ key, recipients: ids.length })
      }
    }
  }
  return Response.json({ ok: true, at: now, sent })
}
