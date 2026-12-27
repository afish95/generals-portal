import { createClient } from '@/lib/supabase'
import { localDate, round1 } from '@/lib/training'
import { STAT_EXERCISES } from '@/lib/trainingMetrics'
import type { MechResult } from '@/lib/mechanics'
import { MECH_SINCE } from '@/lib/mechSince'
import { TEST, fmtValue, type TestKey } from '@/lib/combine'

/**
 * Everything a player logs, in one list: drills and stats (velo, bat speed…), bullpens, Mechanics Checks, Strength Combine
 * scores and Rapsodo pens. Every "Recent Logs" list in the app reads this, so a new kind of log only gets added here.
 */
export type Opens =
  | { kind: 'pen'; id: number }
  | { kind: 'mech'; id: number }
  | { kind: 'stat'; exerciseId: number; day: string }
  | { kind: 'combine'; rows: [string, string][] }
  | { kind: 'link'; href: string }
export type LogRow = { key: string; athlete: string; day: string; at: string; title: string; line: string; pr?: boolean; /** change from his last time, for tracked stats */ delta?: number | null; lower?: boolean; digits?: number; opens?: Opens; /** training tool: 'mech', or the bullpen script's id */ tool?: string }
export type LogKind = 'stat' | 'pen' | 'mech' | 'combine' | 'rapsodo'

type Ex = { id: number; name: string; tracking: string; unit: string | null }
export type SetLog = { id: number; athlete_id: string; exercise_id: number; value: number | null; reps: number | null; weight: number | null; attempts: number | null; logged_at: string }
type Pen = { id: number; player_id: string; script_id: number | null; session_title: string | null; session_date: string; created_at: string; total_pitches: number; strikes_count: number; intended_hits_count: number; batters_faced: number | null; aheads_count: number | null; bullpen_score: number | null; game: { big: string; label: string } | null }
type Mech = { id: number; athlete_id: string; created_at: string } & Pick<MechResult, 'metrics' | 'extras'>
type Comb = { athlete_id: string; test: string; tested_on: string; value: number | null }
type Rap = { session_date: string; velo: number | null; pitch_type: string | null }

const pct = (n: number, d: number | null | undefined) => (d ? Math.round((100 * n) / d) : 0)
export const dayOf = (iso: string) => localDate(new Date(iso))
const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString()
const group = <T,>(xs: T[], key: (x: T) => string) => {
  const m = new Map<string, T[]>()
  for (const x of xs) (m.get(key(x)) || m.set(key(x), []).get(key(x))!).push(x)
  return m
}

/** The number that counts for one set: percent for accuracy, pounds for weights, else the value */
export const setMark = (tracking: string, x: SetLog) => (tracking === 'accuracy' ? (x.attempts ? (100 * Number(x.value ?? 0)) / x.attempts : null) : tracking === 'weight' ? x.weight : x.value == null ? null : Number(x.value))
export const bestMark = (tracking: string, sets: SetLog[]) => {
  const v = sets.map((x) => setMark(tracking, x)).filter((n): n is number => n != null)
  return v.length ? (tracking === 'time' ? Math.min(...v) : Math.max(...v)) : null
}
export const markUnit = (tracking: string, unit: string | null) => (tracking === 'accuracy' ? '%' : tracking === 'weight' ? ' lb' : unit ? ` ${unit}` : '')

/** One player's logs (athleteId), or the whole team's since a day. Players only ever get their own rows (database rules). */
export async function loadLogs({ athleteId, since, only, all = false }: { athleteId?: string; since?: string; only?: LogKind[]; /** every row, not just the latest */ all?: boolean }): Promise<LogRow[]> {
  const sb = createClient()
  const want = (k: LogKind) => !only || only.includes(k)
  const none = Promise.resolve({ data: [] as unknown })
  const sets = () => {
    let q = sb.from('set_logs').select('id, athlete_id, exercise_id, value, reps, weight, attempts, logged_at').lte('logged_at', new Date(Date.now() + 864e5).toISOString()).order('logged_at', { ascending: false }).limit(athleteId ? 400 : 600)
    if (athleteId) q = q.eq('athlete_id', athleteId)
    return since ? q.gte('logged_at', since) : q
  }
  const pens = () => {
    let q = sb.from('bullpen_sessions').select('id, player_id, script_id, session_title, session_date, created_at, total_pitches, strikes_count, intended_hits_count, batters_faced, aheads_count, bullpen_score, game').order('created_at', { ascending: false }).limit(all ? 1000 : athleteId ? 60 : 100)
    if (athleteId) q = q.eq('player_id', athleteId)
    return since ? q.gte('created_at', since) : q
  }
  const mechs = () => {
    let q = sb.from('mechanics_checks').select('id, athlete_id, created_at, metrics, extras').gte('created_at', since && since > MECH_SINCE ? since : MECH_SINCE).order('created_at', { ascending: false }).limit(all ? 1000 : athleteId ? 60 : 150)
    if (athleteId) q = q.eq('athlete_id', athleteId)
    return q
  }
  const combs = () => {
    let q = sb.from('combine_results').select('athlete_id, test, tested_on, value').not('value', 'is', null).order('tested_on', { ascending: false }).limit(athleteId ? 200 : 600)
    if (athleteId) q = q.eq('athlete_id', athleteId)
    return since ? q.gte('tested_on', dayOf(since)) : q
  }
  // The mechanics math is big and every screen's Recent Logs comes through here, so it loads alongside the data, not with the page
  const mathReady = want('mech') ? Promise.all([import('@/lib/mechanics'), import('@/lib/mechPlan')]).catch(() => null) : null
  let prQ = sb.from('pr_events').select('set_log_id')
  if (athleteId) prQ = prQ.eq('athlete_id', athleteId)
  if (since) prQ = prQ.gte('achieved_at', since)
  const [l, b, m, c, r, p] = await Promise.all([
    want('stat') ? sets() : none,
    want('pen') ? pens() : none,
    want('mech') ? mechs() : none,
    want('combine') ? combs() : none,
    want('rapsodo') && athleteId ? sb.from('rapsodo_pitches').select('session_date, velo, pitch_type').eq('athlete_id', athleteId).order('pitched_at', { ascending: false }).limit(1500) : none,
    want('stat') ? prQ : none,
  ])
  const out: LogRow[] = []

  // Drills and stats: one row per player per drill per day
  const logs = (l.data as SetLog[]) || []
  const exIds = [...new Set(logs.map((x) => x.exercise_id))]
  const { data: ex } = exIds.length ? await sb.from('exercises').select('id, name, tracking, unit').in('id', exIds) : { data: [] }
  const exMap = new Map(((ex as Ex[]) || []).map((e) => [e.id, e]))
  const prIds = new Set(((p.data as { set_log_id: number | null }[]) || []).map((x) => x.set_log_id))
  const tracked = new Set<number>(STAT_EXERCISES.map((s) => s.exerciseId))
  const byDay = [...group(logs, (x) => `${x.athlete_id}|${dayOf(x.logged_at)}|${x.exercise_id}`)]
  const lastBest = new Map<string, number>()
  // oldest first, so each day can look back at the time before it
  for (const [k, g] of byDay.reverse()) {
    const e = exMap.get(g[0].exercise_id)
    if (!e) continue
    const best = bestMark(e.tracking, g)
    const reps = g.reduce((s, x) => s + (x.reps ?? 0), 0)
    const pk = `${g[0].athlete_id}|${e.id}`
    const prev = lastBest.get(pk)
    if (best != null) lastBest.set(pk, best)
    const day = dayOf(g[0].logged_at)
    out.push({
      key: `l${k}`,
      athlete: g[0].athlete_id,
      day,
      at: g.map((x) => x.logged_at).sort().pop()!,
      title: e.name,
      line: [
        best != null ? `${round1(best)}${markUnit(e.tracking, e.unit)}` : reps ? `${reps} reps` : 'Done',
        e.tracking === 'accuracy' && g.length === 1 && g[0].attempts ? `${round1(Number(g[0].value ?? 0))}/${g[0].attempts}` : null,
        g.length > 1 ? `${g.length} sets` : null,
      ].filter(Boolean).join(' · '),
      pr: g.some((x) => prIds.has(x.id)),
      delta: tracked.has(e.id) && best != null && prev != null ? best - prev : null,
      lower: e.tracking === 'time',
      digits: e.tracking === 'time' ? 2 : 1,
      opens: { kind: 'stat', exerciseId: e.id, day },
    })
  }

  for (const s of (b.data as Pen[]) || [])
    out.push({
      key: `b${s.id}`,
      athlete: s.player_id,
      day: s.session_date,
      at: s.created_at,
      title: s.session_title || 'Bullpen',
      line: s.game
        ? `${s.game.big} ${s.game.label} · ${s.total_pitches}P`
        : s.batters_faced
        ? `${s.total_pitches}P · ${pct(s.aheads_count ?? 0, s.batters_faced)}% Ahead`
        : `${s.total_pitches}P · ${pct(s.strikes_count, s.total_pitches)}% K · ${pct(s.intended_hits_count, s.total_pitches)}% Zone${s.bullpen_score != null ? ` · Score ${Number(s.bullpen_score) > 0 ? '+' : ''}${round1(Number(s.bullpen_score))}` : ''}`,
      opens: { kind: 'pen', id: s.id },
      tool: s.script_id != null ? String(s.script_id) : undefined,
    })

  // A Mechanics Check is usually 3 pitches: one row a day, opening the newest (the report has a button for each pitch)
  const checks = (m.data as unknown as Mech[]) || []
  const math = checks.length ? await mathReady : null
  const verdict = (res: MechResult) => {
    if (!math) return null
    const [{ mphShort }, { focusOf, needsRefilm }] = math
    const f = focusOf(res)
    return needsRefilm(res) ? 'Re-Film' : f.fix ? `${f.fix.title} −${mphShort(f.mph)}` : 'On Track'
  }
  for (const [k, g] of group(checks, (x) => `${x.athlete_id}|${dayOf(x.created_at)}`)) {
    const x = g[0]
    const res = { metrics: x.metrics || {}, extras: x.extras || {} } as MechResult
    const velo = Math.max(0, ...g.map((q) => Number(q.extras?.velo) || 0))
    out.push({
      key: `m${k}`,
      athlete: x.athlete_id,
      day: dayOf(x.created_at),
      at: x.created_at,
      title: 'Mechanics Check',
      line: [g.length > 1 ? `${g.length} pitches` : null, velo ? `${round1(velo)} mph` : null, verdict(res)].filter(Boolean).join(' · '),
      opens: { kind: 'mech', id: x.id },
      tool: 'mech',
    })
  }

  for (const [k, g] of group((c.data as Comb[]) || [], (x) => `${x.athlete_id}|${x.tested_on}`)) {
    const names = [...new Set(g.map((x) => TEST[x.test as TestKey]?.name || x.test))]
    out.push({ key: `c${k}`, athlete: g[0].athlete_id, day: g[0].tested_on, at: noon(g[0].tested_on), title: 'Strength Combine', line: names.join(', '), opens: { kind: 'combine', rows: g.map((x) => [TEST[x.test as TestKey]?.name || x.test, TEST[x.test as TestKey] ? fmtValue(x.test as TestKey, Number(x.value)) : String(x.value)]) } })
  }

  for (const [d, ps] of group((r.data as Rap[]) || [], (x) => x.session_date)) {
    const v = ps.map((x) => Number(x.velo)).filter((x) => x > 0)
    const types = new Set(ps.map((x) => x.pitch_type).filter(Boolean)).size
    out.push({ key: `r${d}`, athlete: athleteId!, day: d, at: noon(d), title: 'Rapsodo Bullpen', line: [`${ps.length}P`, v.length ? `Max ${round1(Math.max(...v))} mph` : null, types ? `${types} pitch type${types === 1 ? '' : 's'}` : null].filter(Boolean).join(' · '), opens: { kind: 'link', href: `/arsenal?player=${athleteId}` } })
  }
  return out.sort((a, z) => z.at.localeCompare(a.at))
}
